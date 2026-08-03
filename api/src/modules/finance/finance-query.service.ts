import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { CreateSupplierDto } from './dto/finance.dto';
import {
  CashAccount, CashAccountDocument, FinancialCategory, FinancialCategoryDocument,
  FinancialEntry, FinancialEntryDocument, FinancialSettlement, FinancialSettlementDocument,
  PurchaseOrder, PurchaseOrderDocument, Supplier, SupplierDocument,
} from './schemas/finance.schema';

const CATEGORY_SEEDS = [
  ['payable', 'Compras e fornecedores', 'purchases'],
  ['payable', 'Despesas operacionais', 'expenses'],
  ['receivable', 'Vendas', 'sales'],
  ['receivable', 'Eventos', 'events'],
  ['receivable', 'Assinaturas', 'subscriptions'],
] as const;

const ACCOUNT_SEEDS = [
  ['Caixa físico', 'cash', 'cash'],
  ['Banco/Pix', 'bank', 'bank'],
  ['Mercado Pago', 'gateway', 'gateway'],
] as const;

@Injectable()
export class FinanceQueryService {
  constructor(
    @InjectModel(Supplier.name) private readonly suppliers: Model<SupplierDocument>,
    @InjectModel(FinancialCategory.name) private readonly categories: Model<FinancialCategoryDocument>,
    @InjectModel(CashAccount.name) private readonly accounts: Model<CashAccountDocument>,
    @InjectModel(FinancialEntry.name) private readonly entries: Model<FinancialEntryDocument>,
    @InjectModel(FinancialSettlement.name) private readonly settlements: Model<FinancialSettlementDocument>,
    @InjectModel(PurchaseOrder.name) private readonly purchases: Model<PurchaseOrderDocument>,
  ) {}

  async bootstrap() {
    for (const [direction, name, systemKey] of CATEGORY_SEEDS) {
      await this.categories.updateOne(
        { systemKey }, { $setOnInsert: { direction, name, systemKey, active: true } }, { upsert: true },
      ).exec();
    }
    for (const [name, type, systemKey] of ACCOUNT_SEEDS) {
      await this.accounts.updateOne(
        { systemKey }, { $setOnInsert: { name, type, systemKey, openingBalance: 0, active: true } }, { upsert: true },
      ).exec();
    }
  }

  listSuppliers() { return this.suppliers.find().sort({ active: -1, name: 1 }).exec(); }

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

  cashFlow(from: Date, to: Date) {
    return this.entries.aggregate([
      { $match: { status: { $nin: ['canceled'] }, dueDate: { $gte: from, $lte: to } } },
      { $group: { _id: { date: { $dateToString: { date: '$dueDate', format: '%Y-%m-%d' } }, direction: '$direction' }, amount: { $sum: '$openAmount' } } },
      { $sort: { '_id.date': 1 } },
    ]).exec();
  }

  listPurchases() { return this.purchases.find().sort({ createdAt: -1 }).limit(300).exec(); }

  private markOverdue() {
    return this.entries.updateMany(
      { status: { $in: ['scheduled', 'partial'] }, dueDate: { $lt: new Date() }, openAmount: { $gt: 0 } },
      { $set: { status: 'overdue' } },
    ).exec();
  }
}
