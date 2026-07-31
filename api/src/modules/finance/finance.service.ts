import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { randomUUID } from 'node:crypto';
import { Model, Types } from 'mongoose';
import { StockService } from '../stock/stock.service';
import { Product, ProductDocument } from '../products/schemas/product.schema';
import type { OrderDocument } from '../orders/schemas/order.schema';
import type {
  EventProposalDocument, FlowerSubscriptionDocument, FlowerSubscriptionPlanDocument,
} from '../commercial/schemas/commercial.schema';
import {
  CreateEntryDto, CreatePurchaseDto, CreateSupplierDto, ReceivePurchaseDto,
  ReverseSettlementDto, SettleEntryDto,
} from './dto/finance.dto';
import {
  CashAccount, CashAccountDocument, FinancialCategory, FinancialCategoryDocument,
  FinancialEntry, FinancialEntryDocument, FinancialSettlement, FinancialSettlementDocument,
  PurchaseOrder, PurchaseOrderDocument, Supplier, SupplierDocument,
} from './schemas/finance.schema';

@Injectable()
export class FinanceService {
  constructor(
    @InjectModel(Supplier.name) private readonly suppliers: Model<SupplierDocument>,
    @InjectModel(FinancialCategory.name) private readonly categories: Model<FinancialCategoryDocument>,
    @InjectModel(CashAccount.name) private readonly accounts: Model<CashAccountDocument>,
    @InjectModel(FinancialEntry.name) private readonly entries: Model<FinancialEntryDocument>,
    @InjectModel(FinancialSettlement.name) private readonly settlements: Model<FinancialSettlementDocument>,
    @InjectModel(PurchaseOrder.name) private readonly purchases: Model<PurchaseOrderDocument>,
    @InjectModel(Product.name) private readonly products: Model<ProductDocument>,
    private readonly stock: StockService,
  ) {}

  async bootstrap() {
    const categorySeeds = [
      ['payable', 'Compras e fornecedores', 'purchases'],
      ['payable', 'Despesas operacionais', 'expenses'],
      ['receivable', 'Vendas', 'sales'],
      ['receivable', 'Eventos', 'events'],
      ['receivable', 'Assinaturas', 'subscriptions'],
    ];
    for (const [direction, name, systemKey] of categorySeeds) {
      await this.categories.updateOne(
        { systemKey },
        { $setOnInsert: { direction, name, systemKey, active: true } },
        { upsert: true },
      ).exec();
    }
    const accountSeeds = [
      ['Caixa físico', 'cash', 'cash'],
      ['Banco/Pix', 'bank', 'bank'],
      ['Mercado Pago', 'gateway', 'gateway'],
    ];
    for (const [name, type, systemKey] of accountSeeds) {
      await this.accounts.updateOne(
        { systemKey },
        { $setOnInsert: { name, type, systemKey, openingBalance: 0, active: true } },
        { upsert: true },
      ).exec();
    }
  }

  async listSuppliers() { return this.suppliers.find().sort({ active: -1, name: 1 }).exec(); }
  createSupplier(dto: CreateSupplierDto) {
    return this.suppliers.create({ ...dto, document: dto.document?.replace(/\D/g, '') ?? '' });
  }
  async archiveSupplier(id: string) {
    const supplier = await this.suppliers.findByIdAndUpdate(id, { $set: { active: false } }, { new: true }).exec();
    if (!supplier) throw new NotFoundException('Fornecedor não encontrado.');
    return supplier;
  }

  async configuration() {
    await this.bootstrap();
    const [categories, accounts] = await Promise.all([
      this.categories.find({ active: true }).sort({ direction: 1, name: 1 }).exec(),
      this.accounts.find({ active: true }).sort({ type: 1 }).exec(),
    ]);
    return { categories, accounts };
  }

  async listEntries(query: { direction?: string; status?: string }) {
    const filter: Record<string, unknown> = {};
    if (query.direction) filter.direction = query.direction;
    if (query.status) filter.status = query.status;
    await this.markOverdue();
    return this.entries.find(filter).sort({ dueDate: 1, createdAt: -1 }).limit(500).exec();
  }

  async createEntry(dto: CreateEntryDto, by: string) {
    const now = new Date();
    return this.entries.create({
      direction: dto.direction,
      description: dto.description,
      counterpartType: dto.counterpartType ?? 'other',
      counterpartId: dto.counterpartId ?? '',
      counterpartName: dto.counterpartName ?? '',
      categoryId: dto.categoryId ? new Types.ObjectId(dto.categoryId) : null,
      competenceDate: dto.competenceDate ? new Date(dto.competenceDate) : now,
      issueDate: now,
      dueDate: new Date(dto.dueDate),
      originalAmount: dto.amount,
      netAmount: dto.amount,
      settledAmount: 0,
      openAmount: dto.amount,
      status: 'scheduled',
      origin: { type: 'manual', id: '', installment: 1, sourceKey: `manual:${randomUUID()}` },
      notes: dto.notes ?? '',
      createdBy: by,
    });
  }

  async settleEntry(id: string, dto: SettleEntryDto, by: string, sourceKey?: string) {
    const key = sourceKey ?? `manual-settlement:${randomUUID()}`;
    const existing = await this.settlements.findOne({ sourceKey: key }).exec();
    if (existing) return existing;
    const entry = await this.entries.findOneAndUpdate(
      { _id: id, status: { $nin: ['canceled', 'settled'] }, openAmount: { $gte: dto.amount } },
      {
        $inc: { settledAmount: dto.amount, openAmount: -dto.amount },
      },
      { new: true },
    ).exec();
    if (!entry) throw new BadRequestException('Título inválido ou valor maior que o saldo.');
    entry.status = entry.openAmount === 0 ? 'settled' : 'partial';
    await entry.save();
    return this.settlements.create({
      entryId: entry._id,
      type: 'settlement',
      amount: dto.amount,
      occurredAt: new Date(dto.occurredAt),
      cashAccountId: new Types.ObjectId(dto.cashAccountId),
      paymentMethod: dto.paymentMethod,
      sourceKey: key,
      note: dto.note ?? '',
      createdBy: by,
    });
  }

  async reverseSettlement(id: string, dto: ReverseSettlementDto, by: string) {
    const original = await this.settlements.findById(id).exec();
    if (!original || original.type !== 'settlement') throw new NotFoundException('Baixa não encontrada.');
    const sourceKey = `reversal:${original.id}`;
    const exists = await this.settlements.findOne({ sourceKey }).exec();
    if (exists) return exists;
    const entry = await this.entries.findByIdAndUpdate(
      original.entryId,
      { $inc: { settledAmount: -original.amount, openAmount: original.amount }, $set: { status: 'partial' } },
      { new: true },
    ).exec();
    if (!entry) throw new NotFoundException('Título não encontrado.');
    if (entry.settledAmount === 0) {
      entry.status = entry.dueDate < new Date() ? 'overdue' : 'scheduled';
      await entry.save();
    }
    return this.settlements.create({
      entryId: original.entryId, type: 'reversal', amount: original.amount,
      occurredAt: new Date(), cashAccountId: original.cashAccountId,
      paymentMethod: original.paymentMethod, sourceKey,
      reversedSettlementId: original._id, note: dto.reason ?? '', createdBy: by,
    });
  }

  async cancelEntry(id: string, reason: string) {
    const entry = await this.entries.findById(id).exec();
    if (!entry) throw new NotFoundException('Título não encontrado.');
    if (entry.settledAmount > 0) throw new BadRequestException('Estorne as baixas antes de cancelar.');
    entry.status = 'canceled'; entry.canceledAt = new Date(); entry.cancellationReason = reason;
    return entry.save();
  }

  async dashboard() {
    await this.bootstrap();
    await this.markOverdue();
    const now = new Date();
    const in30 = new Date(now.getTime() + 30 * 86400_000);
    const [summary, settlementRows, accounts] = await Promise.all([
      this.entries.aggregate([
        { $match: { status: { $nin: ['canceled', 'settled'] } } },
        { $group: { _id: { direction: '$direction', status: '$status' }, amount: { $sum: '$openAmount' }, count: { $sum: 1 } } },
      ]).exec(),
      this.settlements.aggregate([
        { $match: { occurredAt: { $gte: new Date(now.getFullYear(), now.getMonth(), 1) } } },
        { $lookup: { from: 'financialentries', localField: 'entryId', foreignField: '_id', as: 'entry' } },
        { $unwind: '$entry' },
        { $group: { _id: '$entry.direction', amount: { $sum: { $cond: [{ $eq: ['$type', 'reversal'] }, { $multiply: ['$amount', -1] }, '$amount'] } } } },
      ]).exec(),
      this.accounts.find({ active: true }).exec(),
    ]);
    const projected = await this.entries.aggregate([
      { $match: { status: { $in: ['scheduled', 'partial', 'overdue'] }, dueDate: { $lte: in30 } } },
      { $group: { _id: '$direction', amount: { $sum: '$openAmount' } } },
    ]).exec();
    return { summary, realizedThisMonth: settlementRows, projected30Days: projected, accounts };
  }

  async cashFlow(from: Date, to: Date) {
    return this.entries.aggregate([
      { $match: { status: { $nin: ['canceled'] }, dueDate: { $gte: from, $lte: to } } },
      { $group: { _id: { date: { $dateToString: { date: '$dueDate', format: '%Y-%m-%d' } }, direction: '$direction' }, amount: { $sum: '$openAmount' } } },
      { $sort: { '_id.date': 1 } },
    ]).exec();
  }

  async ensureOrderReceivable(order: OrderDocument) {
    const sourceKey = `receivable:order:${order.id}`;
    let entry = await this.entries.findOne({ 'origin.sourceKey': sourceKey }).exec();
    if (!entry) {
      const sales = await this.categories.findOne({ systemKey: 'sales' }).exec();
      entry = await this.entries.create({
        direction: 'receivable', description: `Pedido #${order.id.slice(-6).toUpperCase()}`,
        counterpartType: 'customer', counterpartId: order.customerId ? String(order.customerId) : '',
        counterpartName: order.customerName, categoryId: sales?._id ?? null,
        competenceDate: order.createdAt ?? new Date(), issueDate: order.createdAt ?? new Date(),
        dueDate: order.createdAt ?? new Date(), originalAmount: order.total,
        netAmount: order.total, settledAmount: 0, openAmount: order.total,
        status: 'scheduled', origin: { type: 'order', id: order.id, installment: 1, sourceKey },
        createdBy: 'sistema',
      });
    }
    if (order.paymentStatus === 'approved' && entry.openAmount > 0) {
      await this.bootstrap();
      const method = order.payments?.[0]?.method ?? order.paymentMethod ?? 'pix';
      const systemKey = method === 'dinheiro' ? 'cash' : method.includes('cartao') ? 'gateway' : 'bank';
      const account = await this.accounts.findOne({ systemKey }).exec();
      if (account) await this.settleEntry(entry.id, {
        amount: entry.openAmount, occurredAt: new Date().toISOString(),
        cashAccountId: account.id, paymentMethod: method,
      }, 'sistema', `settlement:order:${order.id}:approved`);
    }
    return entry;
  }

  async ensureProposalReceivables(proposal: EventProposalDocument) {
    const total = proposal.items.reduce((sum, item) => sum + item.quantity * item.unitPrice, 0) - proposal.discount;
    const category = await this.categories.findOne({ systemKey: 'events' }).exec();
    return this.entries.findOneAndUpdate(
      { 'origin.sourceKey': `receivable:proposal:${proposal.id}:installment:1` },
      { $setOnInsert: {
        direction: 'receivable', description: proposal.title,
        counterpartType: 'customer', counterpartName: proposal.customerName,
        categoryId: category?._id ?? null, competenceDate: new Date(),
        issueDate: new Date(), dueDate: proposal.eventDate,
        originalAmount: total, netAmount: total, settledAmount: 0, openAmount: total,
        status: 'scheduled',
        origin: { type: 'proposal', id: proposal.id, installment: 1, sourceKey: `receivable:proposal:${proposal.id}:installment:1` },
        createdBy: 'sistema',
      } },
      { upsert: true, new: true },
    ).exec();
  }

  async ensureSubscriptionReceivable(
    subscription: FlowerSubscriptionDocument,
    plan: FlowerSubscriptionPlanDocument,
  ) {
    const competence = new Date().toISOString().slice(0, 7);
    const sourceKey = `receivable:subscription:${subscription.id}:${competence}`;
    const category = await this.categories.findOne({ systemKey: 'subscriptions' }).exec();
    return this.entries.findOneAndUpdate(
      { 'origin.sourceKey': sourceKey },
      { $setOnInsert: {
        direction: 'receivable', description: `${plan.name} · ${competence}`,
        counterpartType: 'customer', counterpartName: subscription.customerName,
        categoryId: category?._id ?? null, competenceDate: new Date(),
        issueDate: new Date(), dueDate: subscription.nextDeliveryAt ?? new Date(),
        originalAmount: plan.price, netAmount: plan.price, settledAmount: 0, openAmount: plan.price,
        status: 'scheduled',
        origin: { type: 'subscription', id: subscription.id, installment: 1, sourceKey },
        createdBy: 'sistema',
      } },
      { upsert: true, new: true },
    ).exec();
  }

  async listPurchases() { return this.purchases.find().sort({ createdAt: -1 }).limit(300).exec(); }
  async createPurchase(dto: CreatePurchaseDto, by: string) {
    const supplier = await this.suppliers.findById(dto.supplierId).exec();
    if (!supplier?.active) throw new BadRequestException('Fornecedor inválido.');
    const products = await this.products.find({ _id: { $in: dto.items.map((i) => i.productId) } }).exec();
    const byId = new Map(products.map((p) => [p.id, p]));
    const items = dto.items.map((item) => {
      const product = byId.get(item.productId);
      if (!product) throw new BadRequestException(`Produto inválido: ${item.productId}`);
      return { productId: product._id, productName: product.name, orderedQuantity: item.quantity, receivedQuantity: 0, unitCost: item.unitCost, expiresAt: item.expiresAt ? new Date(item.expiresAt) : null };
    });
    const subtotal = items.reduce((sum, item) => sum + item.orderedQuantity * item.unitCost, 0);
    const total = subtotal + (dto.freightAmount ?? 0) - (dto.discountAmount ?? 0);
    if (total <= 0 || dto.paymentPlan.reduce((s, p) => s + p.amount, 0) !== total) {
      throw new BadRequestException('As parcelas devem somar o total da compra.');
    }
    return this.purchases.create({
      number: `CP-${Date.now().toString(36).toUpperCase()}`, supplierId: supplier._id,
      supplierName: supplier.name, status: 'draft', expectedAt: dto.expectedAt ? new Date(dto.expectedAt) : null,
      items, freightAmount: dto.freightAmount ?? 0, discountAmount: dto.discountAmount ?? 0,
      total, paymentPlan: dto.paymentPlan.map((p, i) => ({ installment: i + 1, dueDate: new Date(p.dueDate), amount: p.amount })),
      notes: dto.notes ?? '', createdBy: by,
    });
  }

  async orderPurchase(id: string) {
    const purchase = await this.purchases.findById(id).exec();
    if (!purchase || purchase.status !== 'draft') throw new BadRequestException('Compra não está em rascunho.');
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
    purchase.status = 'ordered'; purchase.orderedAt = new Date(); purchase.payableEntryIds = entryIds;
    return purchase.save();
  }

  async receivePurchase(id: string, dto: ReceivePurchaseDto, by: string) {
    const purchase = await this.purchases.findById(id).exec();
    if (!purchase || !['ordered', 'partially_received'].includes(purchase.status)) {
      throw new BadRequestException('Compra não pode ser recebida.');
    }
    for (const received of dto.items) {
      const item = purchase.items.find((i) => String(i.productId) === received.productId);
      if (!item || item.receivedQuantity + received.quantity > item.orderedQuantity) {
        throw new BadRequestException('Quantidade recebida excede a compra.');
      }
      await this.stock.restock(received.productId, received.quantity, `Recebimento ${purchase.number}`, by, {
        cost: item.unitCost, expiresAt: received.expiresAt ?? item.expiresAt?.toISOString(),
      });
      item.receivedQuantity += received.quantity;
    }
    purchase.status = purchase.items.every((i) => i.receivedQuantity === i.orderedQuantity)
      ? 'received' : 'partially_received';
    return purchase.save();
  }

  private markOverdue() {
    return this.entries.updateMany(
      { status: { $in: ['scheduled', 'partial'] }, dueDate: { $lt: new Date() }, openAmount: { $gt: 0 } },
      { $set: { status: 'overdue' } },
    ).exec();
  }
}
