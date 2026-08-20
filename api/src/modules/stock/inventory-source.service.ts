import { ConflictException, Injectable, Logger } from '@nestjs/common';
import { ClientSession, Types } from 'mongoose';
import type { AuthenticatedUser } from 'src/common/roles';
import type { InventorySource } from '../settings/schemas/settings.schema';
import { SettingsService } from '../settings/settings.service';
import { OutboxRepository } from '../outbox/outbox.repository';
import { ProductsRepository } from '../products/products.repository';
import { InventoryItemsRepository } from '../inventory/inventory-items.repository';
import { StockBalancesRepository } from './stock-balances.repository';
import { StockBalanceService } from './stock-balance.service';
import { StockReconciliationRepository } from './stock-reconciliation.repository';

/** Vínculo produto → item de inventário criado pelo backfill (incremento 009). */
const LEGACY_PRODUCT_PREFIX = 'legacy-product:';

export interface SaleDebit {
  productId: string;
  productName: string;
  quantity: number;
}

export interface ProductAvailability {
  productId: string;
  onHand: number;
  reserved: number;
  available: number;
  /** De onde veio o número: a projeção ou o campo legado. */
  source: InventorySource;
}

export interface CutoverReadiness {
  source: InventorySource;
  ready: boolean;
  /** Motivos que impedem a troca. Vazio = pronto. */
  blockers: string[];
  lastRunAt: Date | null;
  legacyDivergences: number;
  productsWithoutBalance: number;
}

/**
 * Fonte de verdade do estoque durante o cutover (D-011, D-012).
 *
 * Enquanto a loja está em `product`, `Product.stock` decide a venda — é o
 * comportamento de hoje, intocado. Em `balance`, quem decide é a projeção de
 * saldo com as reservas que o checkout já cria, e `Product.stock` vira
 * **espelho** para os consumidores antigos (vitrine, feeds, PDV, painel).
 *
 * O adaptador existe para que exista **um único lugar** onde o campo legado é
 * escrito no caminho de venda: sem isso, "parar de escrever" viraria uma
 * caçada por chamadas espalhadas.
 */
@Injectable()
export class InventorySourceService {
  private readonly logger = new Logger(InventorySourceService.name);

  constructor(
    private readonly settings: SettingsService,
    private readonly products: ProductsRepository,
    private readonly balances: StockBalancesRepository,
    private readonly balanceService: StockBalanceService,
    private readonly inventoryItems: InventoryItemsRepository,
    private readonly reconciliation: StockReconciliationRepository,
    private readonly outbox: OutboxRepository,
  ) {}

  async current(): Promise<InventorySource> {
    const settings = await this.settings.getSettings();
    return settings.inventorySourceOfTruth ?? 'product';
  }

  /** A projeção manda nesta loja? */
  async guardsWithBalance(): Promise<boolean> {
    return (await this.current()) === 'balance';
  }

  /**
   * Débito de venda.
   *
   * Em `product`, é o compare-and-swap no campo legado — quem recusa é ele.
   * Em `balance`, o campo é só espelhado (sem guarda) e **quem recusa é a
   * reserva**, criada logo depois na mesma transação: é ela que enxerga o
   * disponível real, com as reservas de outros pedidos já descontadas.
   */
  async debitForSale(
    input: SaleDebit,
    session?: ClientSession,
  ): Promise<{ resultingStock: number; guardedBy: InventorySource } | null> {
    const source = await this.current();
    if (source === 'product') {
      const updated = await this.products.decrementStock(
        input.productId,
        input.quantity,
        session,
      );
      if (!updated) return null;
      return { resultingStock: updated.stock, guardedBy: 'product' };
    }

    const mirrored = await this.products.mirrorStock(
      input.productId,
      -input.quantity,
      session,
    );
    if (!mirrored) return null;
    return { resultingStock: mirrored.stock, guardedBy: 'balance' };
  }

  /**
   * Traduz uma reserva recusada em erro de venda quando é ela que guarda o
   * estoque. Em `product`, a reserva continua sendo apenas proteção da
   * janela até o ledger — e falhar nela não derruba a venda.
   */
  async assertReservation(
    reserved: unknown,
    productName: string,
  ): Promise<void> {
    if (reserved) return;
    if ((await this.current()) !== 'balance') return;
    throw new ConflictException(`Estoque insuficiente para ${productName}.`);
  }

  /** Disponibilidade por produto, na fonte que a loja escolheu. */
  async availability(productIds: string[]): Promise<ProductAvailability[]> {
    const source = await this.current();
    const result: ProductAvailability[] = [];
    for (const productId of productIds) {
      if (!Types.ObjectId.isValid(productId)) continue;
      const product = await this.products.findById(productId);
      if (!product) continue;

      const target = await this.balanceService.resolveTarget(
        productId,
        product.name,
      );
      const balance = target
        ? await this.balances.findOne(target.inventoryItemId, target.locationId)
        : null;

      /*
       * Sem projeção, o número honesto é o do campo legado: dizer "zero"
       * porque a projeção ainda não existe esconderia estoque que existe.
       */
      if (!balance) {
        result.push({
          productId,
          onHand: product.stock,
          reserved: 0,
          available: product.stock,
          source: 'product',
        });
        continue;
      }
      result.push({
        productId,
        onHand: balance.onHand,
        reserved: balance.reserved,
        available: balance.available,
        source,
      });
    }
    return result;
  }

  /**
   * Pré-condições do cutover, medidas — não declaradas.
   *
   * A conferência de estoque (incremento 011) já compara `Product.stock` com
   * a projeção e registra a diferença como `legacy_stock`. Aqui essa medição
   * vira o portão: enquanto houver divergência aberta ou produto sem saldo
   * projetado, a troca é recusada.
   */
  async readiness(): Promise<CutoverReadiness> {
    const source = await this.current();
    const run = await this.reconciliation.findLastCompletedRun();
    const legacyDivergences = run
      ? await this.reconciliation.countDiscrepancies(String(run._id), 'legacy_stock')
      : 0;
    const productsWithoutBalance = await this.countProductsWithoutBalance();

    const blockers: string[] = [];
    if (!run) {
      blockers.push('Nenhuma conferência de estoque concluída.');
    } else if (legacyDivergences > 0) {
      blockers.push(
        `${legacyDivergences} divergência(s) entre Product.stock e o saldo projetado na última conferência.`,
      );
    }
    if (productsWithoutBalance > 0) {
      blockers.push(
        `${productsWithoutBalance} produto(s) ainda sem saldo projetado.`,
      );
    }

    return {
      source,
      ready: blockers.length === 0,
      blockers,
      lastRunAt: run?.finishedAt ?? null,
      legacyDivergences,
      productsWithoutBalance,
    };
  }

  /**
   * Produtos com saldo no campo legado que ainda não têm saldo projetado.
   *
   * O caminho é `produto → item de inventário → saldo`: a projeção é por item
   * e local, e o vínculo com o produto vive no `sourceKey` do item
   * (`legacy-product:{id}`), criado pelo backfill do incremento 009. Enquanto
   * houver produto fora desse caminho, a projeção não cobre a loja inteira —
   * e trocar a fonte esconderia estoque que existe.
   */
  private async countProductsWithoutBalance(): Promise<number> {
    const itemIds = await this.balances.distinctItemsWithBalance();
    const items = await this.inventoryItems.findManyByIds(
      itemIds.map((id) => String(id)),
    );
    const covered = new Set(
      items
        .map((item) => item.sourceKey ?? '')
        .filter((key) => key.startsWith(LEGACY_PRODUCT_PREFIX))
        .map((key) => key.slice(LEGACY_PRODUCT_PREFIX.length)),
    );
    const withStock = await this.products.findWithLegacyStock();
    return withStock.filter((product) => !covered.has(String(product.id))).length;
  }

  /** Troca a fonte de verdade da loja. Voltar para `product` é sempre aceito. */
  async switchTo(
    source: InventorySource,
    actor: AuthenticatedUser,
  ): Promise<CutoverReadiness> {
    const readiness = await this.readiness();
    if (source === readiness.source) return readiness;
    if (source === 'balance' && !readiness.ready) {
      throw new ConflictException(
        `Cutover bloqueado: ${readiness.blockers.join(' ')}`,
      );
    }

    await this.settings.update({ inventorySourceOfTruth: source });
    await this.publish(source, readiness.source, actor);
    this.logger.log(
      `Fonte de verdade do estoque: ${readiness.source} → ${source} (por ${actor.sub}).`,
    );
    return this.readiness();
  }

  private async publish(
    to: InventorySource,
    from: InventorySource,
    actor: AuthenticatedUser,
  ): Promise<void> {
    try {
      await this.outbox.enqueue({
        type: 'inventory.source-of-truth.switched',
        aggregateId: 'inventory-source',
        deduplicationKey: `inventory.source-of-truth.switched:${from}:${to}:${Date.now()}`,
        payload: { from, to, switchedBy: actor.sub },
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'erro desconhecido';
      this.logger.warn(`Evento de cutover não publicado: ${message}`);
    }
  }
}
