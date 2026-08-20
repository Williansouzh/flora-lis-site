import { BadRequestException, Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { Product, ProductDocument } from '../products/schemas/product.schema';
import { StockService } from '../stock/stock.service';
import { OutboxRepository } from '../outbox/outbox.repository';
import { CreatePurchaseDto, ReceivePurchaseDto } from './dto/finance.dto';
import {
  FinancialCategory, FinancialCategoryDocument, FinancialEntry, FinancialEntryDocument,
  PurchaseOrder, PurchaseOrderDocument, Supplier, SupplierDocument,
} from './schemas/finance.schema';
import {
  GoodsReceipt, GoodsReceiptDocument,
} from './schemas/goods-receipt.schema';

/** Quantos dias de venda a sugestão tenta cobrir além do limite de alerta. */
const COVERAGE_DAYS = 7;

export interface PurchaseSuggestion {
  productId: string;
  productName: string;
  stock: number;
  lowStockThreshold: number;
  /** Quanto comprar para sair do limite e cobrir o período. */
  suggestedQuantity: number;
  unitCost: number;
}

@Injectable()
export class FinancePurchaseService {
  constructor(
    @InjectModel(Supplier.name) private readonly suppliers: Model<SupplierDocument>,
    @InjectModel(FinancialCategory.name) private readonly categories: Model<FinancialCategoryDocument>,
    @InjectModel(FinancialEntry.name) private readonly entries: Model<FinancialEntryDocument>,
    @InjectModel(PurchaseOrder.name) private readonly purchases: Model<PurchaseOrderDocument>,
    @InjectModel(Product.name) private readonly products: Model<ProductDocument>,
    @InjectModel(GoodsReceipt.name) private readonly receipts: Model<GoodsReceiptDocument>,
    private readonly stock: StockService,
    private readonly outbox: OutboxRepository,
  ) {}

  async create(dto: CreatePurchaseDto, by: string) {
    const supplier = await this.suppliers.findById(dto.supplierId).exec();
    if (!supplier?.active) throw new BadRequestException('Fornecedor inválido.');
    const products = await this.products.find({ _id: { $in: dto.items.map((item) => item.productId) } }).exec();
    const byId = new Map(products.map((product) => [product.id, product]));
    const items = dto.items.map((item) => {
      const product = byId.get(item.productId);
      if (!product) throw new BadRequestException(`Produto inválido: ${item.productId}`);
      return {
        productId: product._id, productName: product.name,
        orderedQuantity: item.quantity, receivedQuantity: 0, unitCost: item.unitCost,
        expiresAt: item.expiresAt ? new Date(item.expiresAt) : null,
      };
    });
    const subtotal = items.reduce((sum, item) => sum + item.orderedQuantity * item.unitCost, 0);
    const total = subtotal + (dto.freightAmount ?? 0) - (dto.discountAmount ?? 0);
    const installments = dto.paymentPlan.reduce((sum, part) => sum + part.amount, 0);
    if (total <= 0 || installments !== total) {
      throw new BadRequestException('As parcelas devem somar o total da compra.');
    }
    return this.purchases.create({
      number: `CP-${Date.now().toString(36).toUpperCase()}`,
      supplierId: supplier._id, supplierName: supplier.name, status: 'draft',
      expectedAt: dto.expectedAt ? new Date(dto.expectedAt) : null,
      items, freightAmount: dto.freightAmount ?? 0, discountAmount: dto.discountAmount ?? 0,
      total, paymentPlan: dto.paymentPlan.map((part, index) => ({
        installment: index + 1, dueDate: new Date(part.dueDate), amount: part.amount,
      })),
      notes: dto.notes ?? '', createdBy: by,
    });
  }

  async order(id: string) {
    const purchase = await this.purchases.findById(id).exec();
    if (!purchase || purchase.status !== 'draft') {
      throw new BadRequestException('Compra não está em rascunho.');
    }
    const category = await this.categories.findOne({ systemKey: 'purchases' }).exec();
    const entryIds: Types.ObjectId[] = [];
    for (const part of purchase.paymentPlan) {
      const sourceKey = `payable:purchase:${purchase.id}:installment:${part.installment}`;
      const entry = await this.entries.findOneAndUpdate(
        { 'origin.sourceKey': sourceKey },
        { $setOnInsert: {
          direction: 'payable', description: `${purchase.number} · Parcela ${part.installment}`,
          counterpartType: 'supplier', counterpartId: String(purchase.supplierId),
          counterpartName: purchase.supplierName, categoryId: category?._id ?? null,
          competenceDate: new Date(), issueDate: new Date(), dueDate: part.dueDate,
          originalAmount: part.amount, netAmount: part.amount, settledAmount: 0,
          openAmount: part.amount, status: 'scheduled',
          origin: { type: 'purchase', id: purchase.id, installment: part.installment, sourceKey },
          createdBy: 'sistema',
        } },
        { upsert: true, new: true },
      ).exec();
      entryIds.push(entry._id);
    }
    purchase.status = 'ordered';
    purchase.orderedAt = new Date();
    purchase.payableEntryIds = entryIds;
    const ordered = await purchase.save();
    await this.publish('purchase-order.sent', ordered);
    return ordered;
  }

  /**
   * Recebe o que chegou, total ou parcialmente.
   *
   * O recebimento passa a ser um **fato registrado** (`GoodsReceipt`) e
   * idempotente: reenviar a mesma chave não dá entrada de novo. Cada linha é
   * reservada ANTES da entrada no estoque — se o processo cair no meio, ela
   * fica visivelmente pendente e o operador confere; a ordem inversa
   * transformaria a nova tentativa em entrada duplicada.
   */
  async receive(id: string, dto: ReceivePurchaseDto, by: string) {
    const purchase = await this.purchases.findById(id).exec();
    if (!purchase || !['ordered', 'partially_received'].includes(purchase.status)) {
      throw new BadRequestException('Compra não pode ser recebida.');
    }

    const lines = dto.items.map((received) => {
      const item = purchase.items.find(
        (candidate) => String(candidate.productId) === received.productId,
      );
      if (!item || item.receivedQuantity + received.quantity > item.orderedQuantity) {
        throw new BadRequestException('Quantidade recebida excede a compra.');
      }
      return {
        productId: item.productId,
        productName: item.productName,
        quantity: received.quantity,
        // O que chegou vale mais do que o combinado: é ele que virou custo.
        unitCost: received.unitCost ?? item.unitCost,
        expiresAt: received.expiresAt
          ? new Date(received.expiresAt)
          : (item.expiresAt ?? null),
        state: 'claimed' as const,
        movementId: null,
      };
    });

    const receipt = await this.ensureReceipt({
      purchaseOrderId: purchase._id as Types.ObjectId,
      lines,
      notes: (dto.notes ?? '').slice(0, 300),
      receivedBy: by,
      idempotencyKey: dto.idempotencyKey,
    });

    let applied = 0;
    for (const [index, line] of receipt.lines.entries()) {
      if (line.state === 'applied') continue;
      const { movement } = await this.stock.restock(
        String(line.productId),
        line.quantity,
        `Recebimento ${purchase.number}`,
        by,
        {
          cost: line.unitCost,
          expiresAt: line.expiresAt ? line.expiresAt.toISOString() : undefined,
        },
      );
      await this.receipts.updateOne(
        { _id: receipt._id },
        {
          $set: {
            [`lines.${index}.state`]: 'applied',
            [`lines.${index}.movementId`]: movement._id,
          },
        },
      ).exec();
      line.state = 'applied';
      line.movementId = movement._id as Types.ObjectId;
      applied += 1;
    }

    /*
     * O recebido é DERIVADO das conferências, não acumulado: somar aqui
     * faria uma repetição contar de novo, e é justamente isso que a chave de
     * idempotência existe para impedir.
     */
    const totals = await this.receivedByProduct(String(purchase._id));
    for (const item of purchase.items) {
      item.receivedQuantity = Math.min(
        totals[String(item.productId)] ?? 0,
        item.orderedQuantity,
      );
    }
    purchase.status = purchase.items.every(
      (item) => item.receivedQuantity === item.orderedQuantity,
    )
      ? 'received'
      : 'partially_received';
    const saved = await purchase.save();

    if (applied > 0) {
      await this.publish('goods.received', saved, {
        receiptId: String(receipt._id),
        lineCount: receipt.lines.length,
      });
      if (saved.status === 'received') {
        await this.publish('purchase-order.received', saved);
      }
    }
    return saved;
  }

  /** Conferências de uma compra, para a tela conferir o que chegou. */
  listReceipts(purchaseOrderId: string): Promise<GoodsReceiptDocument[]> {
    if (!Types.ObjectId.isValid(purchaseOrderId)) return Promise.resolve([]);
    return this.receipts
      .find({ purchaseOrderId: new Types.ObjectId(purchaseOrderId) })
      .sort({ receivedAt: 1 })
      .limit(200)
      .exec();
  }

  /**
   * O que está faltando, calculado **na hora**.
   *
   * Não há coleção de sugestões: uma sugestão guardada fica errada na venda
   * seguinte, e o valor está no cálculo, não na cópia. A conta é
   * determinística — limite de alerta, saldo atual e cobertura — para que
   * duas pessoas vejam o mesmo número no mesmo instante.
   */
  async suggestions(): Promise<PurchaseSuggestion[]> {
    const low = await this.products
      .find({ $expr: { $lte: ['$stock', '$lowStockThreshold'] } })
      .sort({ stock: 1 })
      .limit(200)
      .exec();
    return low.map((product) => ({
      productId: product.id as string,
      productName: product.name,
      stock: product.stock,
      lowStockThreshold: product.lowStockThreshold,
      suggestedQuantity: Math.max(
        product.lowStockThreshold + COVERAGE_DAYS - product.stock,
        1,
      ),
      unitCost: product.cost ?? 0,
    }));
  }

  /** Quanto já foi conferido por produto, somando as conferências. */
  private async receivedByProduct(
    purchaseOrderId: string,
  ): Promise<Record<string, number>> {
    const receipts = await this.listReceipts(purchaseOrderId);
    const totals: Record<string, number> = {};
    for (const receipt of receipts) {
      for (const line of receipt.lines) {
        const key = String(line.productId);
        totals[key] = (totals[key] ?? 0) + line.quantity;
      }
    }
    return totals;
  }

  private async ensureReceipt(data: {
    purchaseOrderId: Types.ObjectId;
    lines: GoodsReceipt['lines'];
    notes: string;
    receivedBy: string;
    idempotencyKey: string;
  }): Promise<GoodsReceiptDocument> {
    const existing = await this.receipts
      .findOne({ idempotencyKey: data.idempotencyKey })
      .exec();
    if (existing) return existing;
    try {
      return await this.receipts.create(data);
    } catch (err) {
      if ((err as { code?: number }).code !== 11000) throw err;
      const raced = await this.receipts
        .findOne({ idempotencyKey: data.idempotencyKey })
        .exec();
      if (!raced) throw err;
      return raced;
    }
  }

  private async publish(
    type: 'purchase-order.sent' | 'purchase-order.received' | 'goods.received',
    purchase: PurchaseOrderDocument,
    extra: Record<string, unknown> = {},
  ): Promise<void> {
    try {
      await this.outbox.enqueue({
        type,
        aggregateId: String(purchase._id),
        deduplicationKey: `${type}:${String(purchase._id)}:${extra.receiptId ?? purchase.status}`,
        payload: {
          purchaseOrderId: String(purchase._id),
          number: purchase.number,
          supplierId: String(purchase.supplierId),
          status: purchase.status,
          total: purchase.total,
          itemCount: purchase.items.length,
          ...extra,
        },
      });
    } catch {
      // Publicar é observabilidade: nunca desfaz um recebimento já aplicado.
    }
  }
}
