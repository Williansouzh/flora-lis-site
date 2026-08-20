import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { randomUUID } from 'node:crypto';
import { Model, Types } from 'mongoose';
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
} from './schemas/finance.schema';
import { FinancePurchaseService } from './finance-purchase.service';
import { FinanceQueryService } from './finance-query.service';

@Injectable()
export class FinanceService {
  constructor(
    @InjectModel(FinancialCategory.name) private readonly categories: Model<FinancialCategoryDocument>,
    @InjectModel(CashAccount.name) private readonly accounts: Model<CashAccountDocument>,
    @InjectModel(FinancialEntry.name) private readonly entries: Model<FinancialEntryDocument>,
    @InjectModel(FinancialSettlement.name) private readonly settlements: Model<FinancialSettlementDocument>,
    private readonly queries: FinanceQueryService,
    private readonly purchaseCommands: FinancePurchaseService,
  ) {}

  bootstrap() { return this.queries.bootstrap(); }
  listSuppliers() { return this.queries.listSuppliers(); }
  createSupplier(dto: CreateSupplierDto) { return this.queries.createSupplier(dto); }
  archiveSupplier(id: string) { return this.queries.archiveSupplier(id); }
  configuration() { return this.queries.configuration(); }
  listEntries(query: { direction?: string; status?: string }) { return this.queries.listEntries(query); }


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

  dashboard() { return this.queries.dashboard(); }
  cashFlow(from: Date, to: Date) { return this.queries.cashFlow(from, to); }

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

  /**
   * Recebível de UM ciclo da assinatura.
   *
   * `cycleKey` identifica o ciclo e é o que torna a chamada idempotente. O
   * padrão é a competência mensal; planos semanais e quinzenais PRECISAM
   * passar a data do ciclo, senão quatro entregas do mês colapsariam num
   * recebível só e a loja cobraria um quarto do que entregou.
   */
  async ensureSubscriptionReceivable(
    subscription: FlowerSubscriptionDocument,
    plan: FlowerSubscriptionPlanDocument,
    cycleKey?: string,
  ) {
    const competence = cycleKey ?? new Date().toISOString().slice(0, 7);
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

  listPurchases() { return this.queries.listPurchases(); }
  createPurchase(dto: CreatePurchaseDto, by: string) { return this.purchaseCommands.create(dto, by); }
  orderPurchase(id: string) { return this.purchaseCommands.order(id); }
  purchaseSuggestions() { return this.purchaseCommands.suggestions(); }
  purchaseReceipts(id: string) { return this.purchaseCommands.listReceipts(id); }

  receivePurchase(id: string, dto: ReceivePurchaseDto, by: string) {
    return this.purchaseCommands.receive(id, dto, by);
  }
}
