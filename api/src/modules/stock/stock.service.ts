import { randomUUID } from 'node:crypto';
import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { ClientSession, Types } from 'mongoose';
import { ProductsRepository } from '../products/products.repository';
import { ProductDocument } from '../products/schemas/product.schema';
import { StockMovementDocument } from './schemas/stock-movement.schema';
import { StockLotDocument } from './schemas/stock-lot.schema';
import { StockRepository } from './stock.repository';
import { StockLotRepository } from './stock-lot.repository';
import { StockBalanceService, type StockTarget } from './stock-balance.service';
import { StockReservationService } from './stock-reservation.service';
import { StockAllocationService } from './stock-allocation.service';

/** Item de venda a registrar no ledger (vindo do fluxo de pedido). */
export interface SaleEntry {
  productId: string
  productName: string
  quantity: number
  resultingStock: number
}

/** Item de pedido necessário para devolver estoque no cancelamento. */
export interface SaleReversalEntry {
  productId: string
  productName: string
  quantity: number
}

/** Parâmetros opcionais de um lote criado na reposição. */
export interface LotInput {
  expiresAt?: string
  cost?: number
}

@Injectable()
export class StockService {
  private readonly logger = new Logger(StockService.name);

  constructor(
    private readonly products: ProductsRepository,
    private readonly movements: StockRepository,
    private readonly lots: StockLotRepository,
    private readonly balances: StockBalanceService,
    private readonly reservations: StockReservationService,
    private readonly allocations: StockAllocationService,
  ) {}

  /** Reposição/entrada: soma ao estoque, cria um lote e registra o movimento. */
  async restock(
    productId: string,
    quantity: number,
    note: string | undefined,
    by: string,
    lot: LotInput = {},
  ): Promise<{ product: ProductDocument; movement: StockMovementDocument }> {
    const product = await this.products.incrementStock(productId, quantity);
    if (!product) throw new NotFoundException('Produto não encontrado.');

    // Custo informado na entrada vira o custo corrente do produto (p/ margem).
    if (lot.cost != null) {
      await this.products.updateCost(productId, lot.cost);
      product.cost = lot.cost;
    }

    const target = await this.balances.resolveTarget(productId, product.name);
    await this.lots.create({
      productId: new Types.ObjectId(productId),
      productName: product.name,
      quantity,
      initialQuantity: quantity,
      expiresAt: lot.expiresAt ? new Date(lot.expiresAt) : null,
      cost: lot.cost ?? null,
      note: note ?? '',
      by,
      ...targetFields(target),
    });

    const movement = await this.movements.create({
      productId: new Types.ObjectId(productId),
      productName: product.name,
      type: 'entrada',
      delta: quantity,
      resultingStock: product.stock,
      note: note ?? '',
      by,
      ...targetFields(target),
    });
    await this.projectBalance(
      target, product.name, productId, quantity, product.stock, movement,
    );
    return { product, movement };
  }

  /** Ajuste manual (delta ±). Não permite estoque negativo. */
  async adjust(
    productId: string,
    delta: number,
    note: string | undefined,
    by: string,
  ): Promise<{ product: ProductDocument; movement: StockMovementDocument }> {
    const product =
      delta >= 0
        ? await this.products.incrementStock(productId, delta)
        : await this.products.decrementStock(productId, -delta);

    if (!product) {
      // null em decremento = saldo insuficiente; verifica se o produto existe.
      const exists = await this.products.findById(productId);
      if (!exists) throw new NotFoundException('Produto não encontrado.');
      throw new BadRequestException(
        'Ajuste inválido: o estoque não pode ficar negativo.',
      );
    }

    const target = await this.balances.resolveTarget(productId, product.name);
    // Positivo vira lote sem validade; negativo consome FEFO de verdade — e
    // desfaz o ajuste quando os lotes não sustentam a saída.
    if (delta > 0) {
      await this.lots.create({
        productId: new Types.ObjectId(productId),
        productName: product.name,
        quantity: delta,
        initialQuantity: delta,
        expiresAt: null,
        cost: null,
        note: note ?? 'Ajuste de inventário',
        by,
        ...targetFields(target),
      });
    } else {
      await this.allocateOrUndo(
        target, productId, product.name, -delta, product.stock, 'adjustment',
      );
    }

    const movement = await this.movements.create({
      productId: new Types.ObjectId(productId),
      productName: product.name,
      type: 'ajuste',
      delta,
      resultingStock: product.stock,
      note: note ?? '',
      by,
      ...targetFields(target),
    });
    await this.projectBalance(
      target, product.name, productId, delta, product.stock, movement,
    );
    return { product, movement };
  }

  /** Perda/descarte: subtrai do estoque (não pode ficar negativo). */
  async registerLoss(
    productId: string,
    quantity: number,
    note: string | undefined,
    by: string,
  ): Promise<{ product: ProductDocument; movement: StockMovementDocument }> {
    const product = await this.products.decrementStock(productId, quantity);
    if (!product) {
      const exists = await this.products.findById(productId);
      if (!exists) throw new NotFoundException('Produto não encontrado.');
      throw new BadRequestException(
        'Quantidade de perda maior que o estoque disponível.',
      );
    }
    const target = await this.balances.resolveTarget(productId, product.name);
    await this.allocateOrUndo(
      target, productId, product.name, quantity, product.stock, 'loss',
    );
    const movement = await this.movements.create({
      productId: new Types.ObjectId(productId),
      productName: product.name,
      type: 'perda',
      delta: -quantity,
      resultingStock: product.stock,
      note: note ?? '',
      by,
      ...targetFields(target),
    });
    await this.projectBalance(
      target, product.name, productId, -quantity, product.stock, movement,
    );
    return { product, movement };
  }

  /**
   * Registra as saídas de um pedido no ledger e baixa os lotes FEFO
   * (best-effort: o estoque já foi debitado atomicamente no fluxo de pedido;
   * aqui só auditamos e mantemos os lotes em dia).
   */
  async recordSales(
    orderId: string,
    entries: SaleEntry[],
    session?: ClientSession,
  ): Promise<void> {
    if (entries.length === 0) return;
    const targets: (StockTarget | null)[] = [];
    for (const entry of entries) {
      targets.push(
        await this.balances.resolveTarget(
          entry.productId,
          entry.productName,
          session,
        ),
      );
    }
    const created = await this.movements.createMany(
      entries.map((e, index) => ({
        productId: new Types.ObjectId(e.productId),
        productName: e.productName,
        type: 'venda' as const,
        delta: -e.quantity,
        resultingStock: e.resultingStock,
        by: 'sistema',
        orderId: new Types.ObjectId(orderId),
        sourceKey: `order:${orderId}:sale:${index}`,
        ...targetFields(targets[index]),
      })),
      session,
    );
    for (const [index, entry] of entries.entries()) {
      /*
       * A venda online já segurou saldo no momento do pedido: aqui a reserva
       * VIRA a saída, num único compare-and-swap. Só quem não tinha reserva
       * (PDV, pedido antigo) aplica o delta direto.
       */
      const committed = await this.reservations.commitForOrder(
        orderId,
        index,
        String(created[index]?._id ?? ''),
        new Date(),
        session,
      );
      if (!committed) {
        await this.projectBalance(
          targets[index],
          entry.productName,
          entry.productId,
          -entry.quantity,
          entry.resultingStock,
          created[index],
          session,
        );
      }
      await this.allocations.allocate(
        {
          target: targets[index] ?? {
            inventoryItemId: new Types.ObjectId(),
            locationId: new Types.ObjectId(),
          },
          quantity: entry.quantity,
          purpose: 'sale',
          ownerId: orderId,
          movementId: String(created[index]?._id ?? ''),
          idempotencyKey: `order:${orderId}:sale:${index}`,
        },
        session,
      );
    }
  }

  /**
   * Devolve o estoque de um pedido e grava o estorno no MESMO commit da
   * transição para cancelado. Assim duas requisições concorrentes não
   * conseguem devolver as mesmas unidades duas vezes.
   *
   * O movimento usa `ajuste` positivo para manter compatibilidade com os
   * relatórios existentes; `note` e `orderId` preservam a causa auditável.
   */
  async reverseSale(
    orderId: string,
    entries: SaleReversalEntry[],
    session?: ClientSession,
  ): Promise<void> {
    const movements = [];
    const targets: (StockTarget | null)[] = [];
    const resultingStocks: number[] = [];
    for (const entry of entries) {
      const product = await this.products.incrementStock(
        entry.productId,
        entry.quantity,
        session,
      );
      if (!product) {
        throw new NotFoundException(
          `Produto do pedido não encontrado para estorno: ${entry.productName}.`,
        );
      }
      const target = await this.balances.resolveTarget(
        entry.productId,
        entry.productName,
        session,
      );
      targets.push(target);
      resultingStocks.push(product.stock);
      movements.push({
        productId: new Types.ObjectId(entry.productId),
        productName: entry.productName,
        type: 'ajuste' as const,
        delta: entry.quantity,
        resultingStock: product.stock,
        note: `Estorno do pedido ${orderId}`,
        by: 'sistema',
        orderId: new Types.ObjectId(orderId),
        ...targetFields(target),
      });
    }
    if (movements.length === 0) return;
    const created = await this.movements.createMany(movements, session);
    for (const [index, entry] of entries.entries()) {
      // Reserva que nunca virou saída não pode continuar segurando saldo.
      await this.reservations.releaseForOrder(orderId, index, session);
      await this.projectBalance(
        targets[index],
        entry.productName,
        entry.productId,
        entry.quantity,
        resultingStocks[index],
        created[index],
        session,
      );
    }
  }

  /**
   * Saída de MATERIAL (montagem ou perda de produção). Diferente das saídas de
   * catálogo, aqui não existe `Product.stock` a debitar: o item é insumo, e a
   * verdade é o lote. Por isso a alocação FEFO é obrigatória — sem lote que
   * cubra, a saída não acontece.
   */
  async consumeMaterial(
    input: {
      inventoryItemId: Types.ObjectId;
      quantity: number;
      purpose: 'production' | 'loss';
      ownerId: string;
      note: string;
      by: string;
      idempotencyKey: string;
      /** Reserva a consumir; quando ausente, o saldo é baixado direto. */
      reservationId?: Types.ObjectId | null;
    },
    session?: ClientSession,
  ): Promise<{
    movement: StockMovementDocument;
    quantity: number;
    totalCost: number;
  }> {
    const quantity = Math.ceil(input.quantity);
    const locationId = await this.balances.defaultLocationId();
    const target: StockTarget = {
      inventoryItemId: input.inventoryItemId,
      locationId,
    };

    const allocation = await this.allocations.allocate(
      {
        target,
        quantity,
        purpose: input.purpose === 'production' ? 'production' : 'loss',
        ownerId: input.ownerId,
        movementId: null,
        idempotencyKey: input.idempotencyKey,
      },
      session,
    );
    if (allocation.kind === 'insufficient') {
      throw new ConflictException(
        `Os lotes disponíveis não cobrem ${quantity} unidade(s) do material: faltam ${allocation.shortfall}.`,
      );
    }

    const totalCost = allocation.allocations.reduce(
      (sum, entry) => sum + (entry.unitCost ?? 0) * entry.quantity,
      0,
    );

    const movement = await this.movements.create(
      {
        productId: null,
        productName: input.note || 'Material',
        type: input.purpose === 'production' ? 'consumo' : 'perda',
        delta: -quantity,
        // Material não tem saldo de catálogo: o resultante é o do lote.
        resultingStock: 0,
        note: input.note,
        by: input.by,
        sourceKey: input.idempotencyKey,
        inventoryItemId: target.inventoryItemId,
        locationId: target.locationId,
      },
      session,
    );

    /*
     * Com reserva, o saldo sai de `reserved` e `onHand` no mesmo CAS; sem ela,
     * é uma saída direta. Nos dois casos o `onHand` cai exatamente uma vez.
     */
    if (input.reservationId) {
      await this.reservations.commitReservation(
        input.reservationId,
        String(movement._id),
        session,
      );
    } else {
      await this.balances.applyMovement(
        target,
        {
          productId: '',
          productName: input.note || 'Material',
          delta: -quantity,
          resultingStock: 0,
          movementId: String(movement._id),
        },
        session,
      );
    }

    return { movement, quantity, totalCost };
  }

  /**
   * Espelha o movimento na projection de saldo (D-011). Best-effort por
   * definição: `Product.stock` continua sendo a verdade até o incremento 028,
   * e uma projection que derrubasse a venda seria pior do que uma divergente.
   */
  private async projectBalance(
    target: StockTarget | null,
    productName: string,
    productId: string,
    delta: number,
    resultingStock: number,
    movement: StockMovementDocument | undefined,
    session?: ClientSession,
  ): Promise<void> {
    if (!movement) return;
    await this.balances.applyMovement(
      target,
      {
        productId,
        productName,
        delta,
        resultingStock,
        movementId: String(movement._id),
      },
      session,
    );
  }

  /**
   * Saída operada por gente: aloca FEFO de verdade e, se os lotes não
   * sustentarem a quantidade, DESFAZ o débito de estoque e recusa a operação.
   * Consumir metade e seguir em frente seria transformar um erro visível numa
   * divergência silenciosa que só aparece no inventário do mês seguinte.
   */
  private async allocateOrUndo(
    target: StockTarget | null,
    productId: string,
    productName: string,
    quantity: number,
    resultingStock: number,
    purpose: 'loss' | 'adjustment',
  ): Promise<void> {
    if (!target) return;
    /*
     * Produto cadastrado com estoque inicial nunca teve lote. Semear a
     * abertura aqui é o que permite a primeira saída operada sair de algum
     * lote — em vez de ser recusada por um estoque que existe de verdade.
     */
    await this.balances.ensureOpeningBalance(
      target,
      {
        productId,
        productName,
        openingOnHand: resultingStock + quantity,
      },
      new Date(),
    );

    const result = await this.allocations.allocate({
      target,
      quantity,
      purpose,
      ownerId: productId,
      movementId: null,
      idempotencyKey: `${purpose}:${randomUUID()}`,
    });
    if (result.kind !== 'insufficient') return;

    await this.products.incrementStock(productId, quantity);
    throw new ConflictException(
      `Os lotes disponíveis não cobrem ${quantity} unidade(s): faltam ${result.shortfall}. Registre a entrada que está faltando antes.`,
    );
  }

  listByProduct(productId: string): Promise<StockMovementDocument[]> {
    return this.movements.listByProduct(productId);
  }

  /** Lotes de um produto (para exibição na gestão de estoque). */
  listLots(productId: string): Promise<StockLotDocument[]> {
    return this.lots.listByProduct(productId);
  }

  /** Lotes ativos que vencem nos próximos `days` dias. */
  expiringLots(days: number): Promise<StockLotDocument[]> {
    const before = new Date();
    before.setDate(before.getDate() + days);
    return this.lots.listExpiring(before);
  }

  lowStock(): Promise<ProductDocument[]> {
    return this.products.findLowStock();
  }

  countLowStock(): Promise<number> {
    return this.products.countLowStock();
  }
}

/**
 * Referência do movimento para a projection. Sem alvo resolvido o movimento
 * nasce sem referência — legível como antes, e visível na reconciliação.
 */
function targetFields(target: StockTarget | null): {
  inventoryItemId: Types.ObjectId | null;
  locationId: Types.ObjectId | null;
} {
  return {
    inventoryItemId: target?.inventoryItemId ?? null,
    locationId: target?.locationId ?? null,
  };
}
