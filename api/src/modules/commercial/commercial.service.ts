import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { CreateProposalDto, CreateSubscriptionPlanDto, SubscribeDto } from './dto/commercial.dto';
import { EventProposal, EventProposalDocument, FlowerSubscription, FlowerSubscriptionDocument, FlowerSubscriptionPlan, FlowerSubscriptionPlanDocument } from './schemas/commercial.schema';
import { FinanceService } from '../finance/finance.service';

@Injectable()
export class CommercialService {
  private readonly logger = new Logger(CommercialService.name);

  constructor(
    @InjectModel(FlowerSubscriptionPlan.name) private readonly plans: Model<FlowerSubscriptionPlanDocument>,
    @InjectModel(FlowerSubscription.name) private readonly subscriptions: Model<FlowerSubscriptionDocument>,
    @InjectModel(EventProposal.name) private readonly proposals: Model<EventProposalDocument>,
    private readonly finance: FinanceService,
  ) {}
  publicPlans() { return this.plans.find({ active: true }).sort({ price: 1 }).exec(); }
  all() { return Promise.all([
    this.plans.find().sort({ createdAt: -1 }).exec(),
    this.subscriptions.find().sort({ createdAt: -1 }).limit(200).exec(),
    this.proposals.find().sort({ eventDate: 1 }).limit(200).exec(),
  ]).then(([plans, subscriptions, proposals]) => ({ plans, subscriptions, proposals })); }
  createPlan(dto: CreateSubscriptionPlanDto) { return this.plans.create(dto); }
  async subscribe(dto: SubscribeDto) {
    const plan = await this.plans.findOne({ _id: dto.planId, active: true }).exec();
    if (!plan) throw new BadRequestException('Plano de assinatura indisponível.');
    // Preço congelado na adesão: reajuste do plano não retroage a quem já
    // assinou (ver `FlowerSubscription.priceCents`).
    return this.subscriptions.create({
      ...dto,
      status: 'pending',
      priceCents: plan.price,
    });
  }
  createProposal(dto: CreateProposalDto) {
    return this.proposals.create({ ...dto, eventDate: new Date(dto.eventDate), discount: dto.discount ?? 0 });
  }
  /**
   * Muda o estado da assinatura e carimba a data da mudança. `canceledAt` não
   * é enfeite: é o denominador do churn, e sem ele a métrica não existe.
   */
  async setSubscriptionStatus(id: string, status: string) {
    if (!['active', 'paused', 'canceled'].includes(status)) throw new BadRequestException('Status inválido.');
    const now = new Date();
    const stamps: Record<string, unknown> = { status };
    if (status === 'canceled') stamps.canceledAt = now;
    if (status === 'paused') stamps.pausedAt = now;
    if (status === 'active') {
      stamps.pausedAt = null;
      stamps.canceledAt = null;
    }

    const current = await this.subscriptions.findById(id).exec();
    const subscription = await this.subscriptions
      .findByIdAndUpdate(id, { $set: stamps }, { new: true })
      .exec();
    if (!subscription || status !== 'active') return subscription;

    const plan = await this.plans.findById(subscription.planId).exec();
    if (!plan) return subscription;

    // Primeira ativação: começa o relógio da recorrência. Reativar uma
    // assinatura pausada retoma de onde parou, sem cobrar um ciclo extra.
    if (!subscription.startedAt) {
      await this.subscriptions
        .updateOne(
          { _id: id },
          { $set: { startedAt: now, nextDeliveryAt: subscription.nextDeliveryAt ?? now } },
        )
        .exec();
      await this.finance.ensureSubscriptionReceivable(subscription, plan);
    } else if (current?.status === 'paused') {
      this.logger.log(`Assinatura ${id} retomada; ciclo mantido.`);
    }
    return this.subscriptions.findById(id).exec();
  }
  async setProposalStatus(id: string, status: string) {
    if (!['draft', 'sent', 'approved', 'rejected', 'completed'].includes(status)) throw new BadRequestException('Status inválido.');
    const proposal = await this.proposals.findByIdAndUpdate(id, { $set: { status } }, { new: true }).exec();
    if (proposal && status === 'approved') await this.finance.ensureProposalReceivables(proposal);
    return proposal;
  }
}
