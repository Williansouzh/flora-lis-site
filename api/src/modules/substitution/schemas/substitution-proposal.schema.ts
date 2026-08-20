import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';
import { baseToJSON } from 'src/common/schema.helpers';
import { tenantScoped } from 'src/common/tenant-scope.plugin';
import { SUBSTITUTION_MODES, SubstitutionMode } from './substitution-policy.schema';

export const PROPOSAL_STATES = [
  'proposed',
  'approved',
  'rejected',
  'expired',
  'applied',
] as const;
export type ProposalState = (typeof PROPOSAL_STATES)[number];

export type SubstitutionProposalDocument =
  HydratedDocument<SubstitutionProposal>;

/**
 * Proposta de troca de material de um item do pedido.
 *
 * Nada é aplicado sem passar por aqui: trocar rosa por lírio sem avisar é a
 * reclamação que a floricultura leva anos para desfazer. O token de resposta é
 * guardado **em hash** — o link vai para o comprador, o banco guarda só a
 * marca dele.
 */
@Schema({
  collection: 'substitutionproposals',
  timestamps: true,
  toJSON: baseToJSON,
})
export class SubstitutionProposal {
  @Prop({ type: Types.ObjectId, ref: 'Order', required: true })
  orderId: Types.ObjectId;

  @Prop({ required: true, min: 0 })
  orderItemIndex: number;

  @Prop({ type: Types.ObjectId, ref: 'AssemblyJob', default: null })
  jobId: Types.ObjectId | null;

  @Prop({ type: Types.ObjectId, ref: 'InventoryItem', required: true })
  originalInventoryItemId: Types.ObjectId;

  @Prop({ type: Types.ObjectId, ref: 'InventoryItem', required: true })
  substituteInventoryItemId: Types.ObjectId;

  @Prop({ required: true, min: Number.EPSILON })
  quantity: number;

  /** Variação de custo em centavos; negativo é substituto mais barato. */
  @Prop({ required: true, default: 0 })
  costDelta: number;

  /** Percentual de encarecimento sobre o item, para o limite da política. */
  @Prop({ required: true, default: 0 })
  costDeltaPercent: number;

  /** Modo que o comprador escolheu no pedido — congelado na proposta. */
  @Prop({ required: true, enum: SUBSTITUTION_MODES })
  orderMode: SubstitutionMode;

  @Prop({ required: true, min: 1 })
  policyVersion: number;

  @Prop({ required: true, enum: PROPOSAL_STATES, default: 'proposed' })
  state: ProposalState;

  /** Hash do token de resposta. O token em claro só existe no link enviado. */
  @Prop({ default: '' })
  consentTokenHash: string;

  @Prop({ type: Date, default: null })
  expiresAt: Date | null;

  @Prop({ type: Date, default: null })
  decidedAt: Date | null;

  /** `customer`, `system` (pré-aprovado) ou o papel de quem decidiu. */
  @Prop({ default: '' })
  decidedBy: string;

  @Prop({ default: '', maxlength: 300 })
  reason: string;

  @Prop({ required: true })
  idempotencyKey: string;
}

export const SubstitutionProposalSchema =
  SchemaFactory.createForClass(SubstitutionProposal);
tenantScoped(SubstitutionProposalSchema, { indexTenantId: false });

SubstitutionProposalSchema.index(
  { tenantId: 1, idempotencyKey: 1 },
  { unique: true, name: 'tenantId_1_idempotencyKey_1' },
);
SubstitutionProposalSchema.index({ tenantId: 1, orderId: 1, createdAt: 1 });
SubstitutionProposalSchema.index({ tenantId: 1, state: 1, expiresAt: 1 });
