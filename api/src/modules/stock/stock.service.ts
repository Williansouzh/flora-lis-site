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
import { StockRepository } from './stock.repository';

/** Item de venda a registrar no ledger (vindo do fluxo de pedido). */
export interface SaleEntry {
  productId: string
  productName: string
  quantity: number
  resultingStock: number
}

@Injectable()
export class StockService {
  private readonly logger = new Logger(StockService.name);

  constructor(
    private readonly products: ProductsRepository,
    private readonly movements: StockRepository,
  ) {}

  /** Reposição/entrada: soma ao estoque e registra o movimento. */
  async restock(
    productId: string,
    quantity: number,
    note: string | undefined,
    by: string,
  ): Promise<{ product: ProductDocument; movement: StockMovementDocument }> {
    const product = await this.products.incrementStock(productId, quantity);
    if (!product) throw new NotFoundException('Produto não encontrado.');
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
   * Registra as saídas de um pedido no ledger (best-effort: o estoque já foi
   * debitado atomicamente no fluxo de pedido; aqui só auditamos).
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
    } catch (err) {
      // Não falha o pedido por causa do log de auditoria.
      this.logger.error('Falha ao registrar movimentos de venda', err as Error);
    }
  }

  listByProduct(productId: string): Promise<StockMovementDocument[]> {
    return this.movements.listByProduct(productId);
  }

  lowStock(): Promise<ProductDocument[]> {
    return this.products.findLowStock();
  }
}
