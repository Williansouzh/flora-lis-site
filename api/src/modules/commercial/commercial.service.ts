import { BadRequestException, Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { CreateProposalDto, CreateSubscriptionPlanDto, SubscribeDto } from './dto/commercial.dto';
import { EventProposal, EventProposalDocument, FlowerSubscription, FlowerSubscriptionDocument, FlowerSubscriptionPlan, FlowerSubscriptionPlanDocument } from './schemas/commercial.schema';
import { FinanceService } from '../finance/finance.service';

@Injectable()
export class CommercialService {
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
    return this.subscriptions.create({ ...dto, status: 'pending' });
  }
  createProposal(dto: CreateProposalDto) {
    return this.proposals.create({ ...dto, eventDate: new Date(dto.eventDate), discount: dto.discount ?? 0 });
  }
  async setSubscriptionStatus(id: string, status: string) {
    if (!['active', 'paused', 'canceled'].includes(status)) throw new BadRequestException('Status inválido.');
    const subscription = await this.subscriptions.findByIdAndUpdate(id, { $set: { status } }, { new: true }).exec();
    if (subscription && status === 'active') {
      const plan = await this.plans.findById(subscription.planId).exec();
      if (plan) await this.finance.ensureSubscriptionReceivable(subscription, plan);
    }
    return subscription;
  }
  async setProposalStatus(id: string, status: string) {
    if (!['draft', 'sent', 'approved', 'rejected', 'completed'].includes(status)) throw new BadRequestException('Status inválido.');
    const proposal = await this.proposals.findByIdAndUpdate(id, { $set: { status } }, { new: true }).exec();
    if (proposal && status === 'approved') await this.finance.ensureProposalReceivables(proposal);
    return proposal;
  }
}
