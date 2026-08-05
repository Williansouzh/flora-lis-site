import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';
import { baseToJSON } from 'src/common/schema.helpers';
import { tenantScoped } from 'src/common/tenant-scope.plugin';

export type FlowerSubscriptionPlanDocument = HydratedDocument<FlowerSubscriptionPlan>;
@Schema({ timestamps: true, toJSON: baseToJSON })
export class FlowerSubscriptionPlan {
  @Prop({ required: true }) name: string;
  @Prop({ default: '' }) description: string;
  @Prop({ required: true, min: 1 }) price: number;
  @Prop({ required: true, enum: ['weekly', 'biweekly', 'monthly'] }) frequency: string;
  @Prop({ type: [String], default: [] }) productIds: string[];
  @Prop({ default: true, index: true }) active: boolean;
}
export const FlowerSubscriptionPlanSchema = SchemaFactory.createForClass(FlowerSubscriptionPlan);
tenantScoped(FlowerSubscriptionPlanSchema);

export type FlowerSubscriptionDocument = HydratedDocument<FlowerSubscription>;
@Schema({ timestamps: true, toJSON: baseToJSON })
export class FlowerSubscription {
  @Prop({ required: true, index: true }) planId: string;
  @Prop({ required: true }) customerName: string;
  @Prop({ required: true, lowercase: true }) customerEmail: string;
  @Prop({ required: true }) customerPhone: string;
  @Prop({ default: '' }) deliveryAddress: string;
  @Prop({ enum: ['pending', 'active', 'paused', 'canceled'], default: 'pending', index: true })
  status: string;
  @Prop({ type: Date, default: null, index: true }) nextDeliveryAt: Date | null;

  /**
   * Preço congelado na adesão, em centavos. O plano pode ter o preço reajustado
   * amanhã; quem assinou hoje continua pagando o que combinou — reajuste
   * retroativo silencioso é a forma mais rápida de perder um assinante.
   */
  @Prop({ required: true, min: 0, default: 0 }) priceCents: number;

  @Prop({ type: Date, default: null }) startedAt: Date | null;
  @Prop({ type: Date, default: null }) canceledAt: Date | null;
  @Prop({ type: Date, default: null }) pausedAt: Date | null;
  @Prop({ type: Date, default: null }) lastCycleAt: Date | null;

  /** Quantos ciclos já foram gerados — a base do LTV por assinante. */
  @Prop({ required: true, min: 0, default: 0 }) cyclesCount: number;

  createdAt: Date;
}
export const FlowerSubscriptionSchema = SchemaFactory.createForClass(FlowerSubscription);
tenantScoped(FlowerSubscriptionSchema);

export type EventProposalDocument = HydratedDocument<EventProposal>;
@Schema({ _id: false })
export class ProposalItem {
  @Prop({ required: true }) description: string;
  @Prop({ required: true, min: 1 }) quantity: number;
  @Prop({ required: true, min: 0 }) unitPrice: number;
  @Prop({ required: true, min: 0 }) frozenUnitCost: number;
}
const ProposalItemSchema = SchemaFactory.createForClass(ProposalItem);
@Schema({ timestamps: true, toJSON: baseToJSON })
export class EventProposal {
  @Prop({ required: true }) title: string;
  @Prop({ required: true }) customerName: string;
  @Prop({ required: true, lowercase: true }) customerEmail: string;
  @Prop({ default: '' }) customerPhone: string;
  @Prop({ required: true, type: Date }) eventDate: Date;
  @Prop({ default: '' }) venue: string;
  @Prop({ type: [ProposalItemSchema], default: [] }) items: ProposalItem[];
  @Prop({ min: 0, default: 0 }) discount: number;
  @Prop({ enum: ['draft', 'sent', 'approved', 'rejected', 'completed'], default: 'draft', index: true })
  status: string;
  @Prop({ default: '' }) notes: string;
}
export const EventProposalSchema = SchemaFactory.createForClass(EventProposal);
tenantScoped(EventProposalSchema);
