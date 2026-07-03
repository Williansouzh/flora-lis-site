import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';
import { baseToJSON } from 'src/common/schema.helpers';

export const TENANT_PLANS = ['free', 'pro'] as const;
export type TenantPlan = (typeof TENANT_PLANS)[number];

export const TENANT_STATUSES = ['active', 'suspended'] as const;
export type TenantStatus = (typeof TENANT_STATUSES)[number];

export type TenantDocument = HydratedDocument<Tenant>;

/**
 * Uma loja (floricultura) do SaaS. É a ÚNICA coleção de negócio sem escopo de
 * tenant — todas as demais carregam `tenantId` apontando para cá.
 * Resolução: `{slug}.{PLATFORM_DOMAIN}` ou `customDomain` exato.
 */
@Schema({ collection: 'tenants', timestamps: true, toJSON: baseToJSON })
export class Tenant {
  @Prop({ required: true, trim: true })
  name: string;

  /** Subdomínio da loja na plataforma (único, imutável após criação). */
  @Prop({ required: true, unique: true, lowercase: true, trim: true, index: true })
  slug: string;

  /** Domínio próprio (ex.: "www.minhaflora.com.br"). Exclusivo do plano pro. */
  @Prop({ type: String, default: null, lowercase: true, trim: true })
  customDomain: string | null;

  @Prop({ enum: TENANT_STATUSES, default: 'active', index: true })
  status: TenantStatus;

  @Prop({ enum: TENANT_PLANS, default: 'free' })
  plan: TenantPlan;

  /** Início da vigência do plano pago (null = nunca assinou). */
  @Prop({ type: Date, default: null })
  planActivatedAt: Date | null;

  /** ID da assinatura (preapproval) no Mercado Pago da PLATAFORMA. */
  @Prop({ type: String, default: null })
  mpPreapprovalId: string | null;

  /** Marcado ao concluir o wizard de configuração inicial do painel. */
  @Prop({ default: false })
  onboardingCompleted: boolean;

  createdAt: Date;
}

export const TenantSchema = SchemaFactory.createForClass(Tenant);

// Único quando presente. `partialFilterExpression` (e não `sparse`): o campo
// tem default null, e índice sparse INDEXA null — dois tenants sem domínio
// próprio colidiriam com duplicate key no segundo cadastro.
TenantSchema.index(
  { customDomain: 1 },
  { unique: true, partialFilterExpression: { customDomain: { $type: 'string' } } },
);
