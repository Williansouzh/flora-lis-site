import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';
import { baseToJSON } from 'src/common/schema.helpers';
import { tenantScoped } from 'src/common/tenant-scope.plugin';

export type AuditLogDocument = HydratedDocument<AuditLog>;

/**
 * Ações registradas. Lista fechada de propósito: um audit log com ação de
 * texto livre vira lixo não pesquisável em seis meses.
 */
export const AUDIT_ACTIONS = [
  'settings.updated',
  'settings.pix_changed',
  'settings.gateway_changed',
  'order.status_changed',
  'order.refund_succeeded',
  'order.refund_failed',
  'order.refund_partial',
  'order.substitution',
  'order.bouquet_preview',
  'pos.sale',
  'cash.open',
  'cash.close',
  'cash.movement',
  'order.payment_fallback',
  'payment.confirmed_manually',
  'order.payment_initialization_failed',
  'order.payment_initialization_recovered',
  'product.created',
  'product.updated',
  'product.deleted',
  'coupon.created',
  'coupon.deleted',
  'coupon.auto_generated',
  'loyalty.program_updated',
  'loyalty.adjusted',
  'review.approved',
  'review.replied',
  'team.member_added',
  'team.member_removed',
  'team.password_reset',
  'plan.changed',
  'domain.changed',
  'tenant.published',
  'tenant.unpublished',
  'lgpd.export',
  'lgpd.erase',
  'support.impersonate',
  'auth.app_pairing',
] as const;
export type AuditAction = (typeof AUDIT_ACTIONS)[number];

/**
 * Trilha de auditoria por loja. Responde "quem mexeu nisso, quando e de onde" —
 * indispensável num painel multiusuário (master + gerente) que controla chave
 * Pix, preços e status de pedidos.
 *
 * Registro é IMUTÁVEL: nada no sistema atualiza ou apaga um log. A retenção
 * fica por conta do índice TTL abaixo.
 */
@Schema({ collection: 'auditlogs', timestamps: { createdAt: true, updatedAt: false }, toJSON: baseToJSON })
export class AuditLog {
  @Prop({ required: true, enum: AUDIT_ACTIONS, index: true })
  action: AuditAction;

  /** Quem fez. Snapshot do usuário: e-mail e papel valem NA HORA do evento. */
  @Prop({ type: Types.ObjectId, default: null })
  actorId: Types.ObjectId | null;

  @Prop({ default: '' })
  actorEmail: string;

  @Prop({ default: '' })
  actorRole: string;

  /** Sobre o quê (ex.: 'order', 'product'), e qual. */
  @Prop({ default: '' })
  entity: string;

  @Prop({ default: '' })
  entityId: string;

  /** Resumo legível do que mudou — é o que o lojista lê na tela. */
  @Prop({ default: '' })
  summary: string;

  /**
   * Campos alterados, sem valores sensíveis. Guardamos QUE a chave Pix mudou,
   * nunca a chave em si: um audit log não pode virar um segundo lugar de onde
   * vazar credencial.
   */
  @Prop({ type: [String], default: [] })
  changedFields: string[];

  @Prop({ default: '' })
  ip: string;

  createdAt: Date;
}

export const AuditLogSchema = SchemaFactory.createForClass(AuditLog);
tenantScoped(AuditLogSchema);

// Consulta padrão da tela: os últimos eventos da loja.
AuditLogSchema.index({ tenantId: 1, createdAt: -1 });

// Retenção de 1 ano — o suficiente para disputa de pedido/pagamento sem
// transformar a coleção num passivo de armazenamento.
AuditLogSchema.index(
  { createdAt: 1 },
  { expireAfterSeconds: 365 * 24 * 60 * 60 },
);
