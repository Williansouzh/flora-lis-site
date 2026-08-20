import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';
import { baseToJSON } from 'src/common/schema.helpers';
import { tenantScoped } from 'src/common/tenant-scope.plugin';

/**
 * O que o comprador autorizou (D-015):
 * - `exact`: nada pode ser trocado;
 * - `preapproved`: alternativa equivalente pode entrar sem perguntar;
 * - `ask_me`: qualquer troca precisa de resposta dele.
 */
export const SUBSTITUTION_MODES = ['exact', 'preapproved', 'ask_me'] as const;
export type SubstitutionMode = (typeof SUBSTITUTION_MODES)[number];

export type SubstitutionPolicyDocument = HydratedDocument<SubstitutionPolicy>;

/**
 * Política de substituição da loja, versionada.
 *
 * Existe para que "equivalente" tenha um limite escrito: uma troca que
 * encarece o arranjo além do teto deixa de ser equivalente e passa a exigir
 * consentimento, mesmo de quem pré-aprovou.
 */
@Schema({
  collection: 'substitutionpolicies',
  timestamps: true,
  toJSON: baseToJSON,
})
export class SubstitutionPolicy {
  @Prop({ required: true, min: 1, default: 1 })
  version: number;

  /** Modo sugerido na vitrine quando o comprador não escolhe. */
  @Prop({ required: true, enum: SUBSTITUTION_MODES, default: 'ask_me' })
  defaultMode: SubstitutionMode;

  /**
   * Acima deste aumento de custo, nem pré-aprovação vale: a loja precisa
   * perguntar. Zero significa "qualquer encarecimento exige resposta".
   */
  @Prop({ required: true, min: 0, max: 100, default: 10 })
  preapprovedCostTolerancePercent: number;

  /** Horas que a proposta fica de pé esperando resposta. */
  @Prop({ required: true, min: 1, max: 168, default: 24 })
  consentWindowHours: number;

  @Prop({ required: true, default: true })
  isActive: boolean;
}

export const SubstitutionPolicySchema =
  SchemaFactory.createForClass(SubstitutionPolicy);
tenantScoped(SubstitutionPolicySchema, { indexTenantId: false });

SubstitutionPolicySchema.index(
  { tenantId: 1, version: 1 },
  { unique: true, name: 'tenantId_1_version_1' },
);
