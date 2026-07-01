import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { Types } from 'mongoose';
import { ProductsRepository } from '../products/products.repository';
import { ProductDocument } from '../products/schemas/product.schema';
import { StockMovementDocument } from './schemas/stock-movement.schema';
import { StockLotDocument } from './schemas/stock-lot.schema';
import { StockRepository } from './stock.repository';
import { StockLotRepository } from './stock-lot.repository';

/** Item de venda a registrar no ledger (vindo do fluxo de pedido). */
export interface SaleEntry {
  productId: string
  productName: string
  quantity: number
  resultingStock: number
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

    await this.lots.create({
      productId: new Types.ObjectId(productId),
      productName: product.name,
      quantity,
      initialQuantity: quantity,
      expiresAt: lot.expiresAt ? new Date(lot.expiresAt) : null,
      cost: lot.cost ?? null,
      note: note ?? '',
      by,
    });

    const movement = await this.movements.create({
      productId: new Types.ObjectId(productId),
      productName: product.name,
      type: 'entrada',
      delta: quantity,
      resultingStock: product.stock,
      note: note ?? '',
      by,
    });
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

    // Mantém os lotes em sincronia: positivo vira lote sem validade; negativo
    // consome FEFO (best-effort — o estoque já é a verdade atômica).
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
      });
    } else {
      await this.consumeFEFO(productId, -delta);
    }

    const movement = await this.movements.create({
      productId: new Types.ObjectId(productId),
      productName: product.name,
      type: 'ajuste',
      delta,
      resultingStock: product.stock,
      note: note ?? '',
      by,
    });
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
    await this.consumeFEFO(productId, quantity);
    const movement = await this.movements.create({
      productId: new Types.ObjectId(productId),
      productName: product.name,
      type: 'perda',
      delta: -quantity,
      resultingStock: product.stock,
      note: note ?? '',
      by,
    });
    return { product, movement };
  }

  /**
   * Registra as saídas de um pedido no ledger e baixa os lotes FEFO
   * (best-effort: o estoque já foi debitado atomicamente no fluxo de pedido;
   * aqui só auditamos e mantemos os lotes em dia).
   */
  async recordSales(orderId: string, entries: SaleEntry[]): Promise<void> {
    if (entries.length === 0) return;
    try {
      await this.movements.createMany(
        entries.map((e) => ({
          productId: new Types.ObjectId(e.productId),
          productName: e.productName,
          type: 'venda' as const,
          delta: -e.quantity,
          resultingStock: e.resultingStock,
          by: 'sistema',
          orderId: new Types.ObjectId(orderId),
        })),
      );
      for (const e of entries) {
        await this.consumeFEFO(e.productId, e.quantity);
      }
    } catch (err) {
      // Não falha o pedido por causa do log de auditoria.
      this.logger.error('Falha ao registrar movimentos de venda', err as Error);
    }
  }

  /**
   * Baixa `quantity` dos lotes do produto pela ordem FEFO. Best-effort: se os
   * lotes não cobrirem o total (ex.: estoque inicial sem lote), apenas registra
   * o que conseguiu — `Product.stock` continua sendo a verdade da disponibilidade.
   */
  private async consumeFEFO(productId: string, quantity: number): Promise<void> {
    try {
      let remaining = quantity;
      const lots = await this.lots.findConsumableByProduct(productId);
      for (const lot of lots) {
        if (remaining <= 0) break;
        const take = Math.min(remaining, lot.quantity);
        const updated = await this.lots.consume(lot.id, take);
        if (updated) remaining -= take;
      }
    } catch (err) {
      this.logger.error('Falha ao baixar lotes FEFO', err as Error);
    }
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
