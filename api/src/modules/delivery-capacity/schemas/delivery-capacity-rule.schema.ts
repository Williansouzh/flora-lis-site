import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';
import { baseToJSON } from 'src/common/schema.helpers';
import { tenantScoped } from 'src/common/tenant-scope.plugin';
import { DELIVERY_WINDOWS, DeliveryWindow } from '../delivery-windows';

/**
 * `recurring` vale para um dia da semana; `date` sobrepõe uma data específica;
 * `blackout` fecha a data. A precedência é essa mesma ordem invertida —
 * véspera de Dia das Mães não pode depender de qual regra foi cadastrada
 * primeiro.
 */
export const CAPACITY_RULE_KINDS = ['recurring', 'date', 'blackout'] as const;
export type CapacityRuleKind = (typeof CAPACITY_RULE_KINDS)[number];

export type DeliveryCapacityRuleDocument =
  HydratedDocument<DeliveryCapacityRule>;

/**
 * Regra de capacidade de entrega (D-017). Ausência de regra significa
 * ilimitado: a loja que nunca configurou capacidade continua funcionando
 * exatamente como antes, e habilitar o controle é cadastrar a primeira regra.
 */
@Schema({
  collection: 'deliverycapacityrules',
  timestamps: true,
  toJSON: baseToJSON,
})
export class DeliveryCapacityRule {
  @Prop({ required: true, enum: CAPACITY_RULE_KINDS })
  kind: CapacityRuleKind;

  /** 0 = domingo. Só em `recurring`. */
  @Prop({ type: Number, default: null, min: 0, max: 6 })
  weekday: number | null;

  /** `YYYY-MM-DD`. Só em `date` e `blackout`. */
  @Prop({ type: String, default: null })
  date: string | null;

  /** Null = vale para todas as janelas do dia. */
  @Prop({ type: String, enum: [...DELIVERY_WINDOWS, null], default: null })
  window: DeliveryWindow | null;

  /** Null = vale para todas as zonas. */
  @Prop({ type: Types.ObjectId, ref: 'DeliveryZone', default: null })
  zoneId: Types.ObjectId | null;

  /** Entregas aceitas na janela. Ignorado em `blackout`. */
  @Prop({ required: true, default: 0, min: 0 })
  capacity: number;

  /** Minutos antes do início da janela em que os pedidos são fechados. */
  @Prop({ required: true, default: 0, min: 0, max: 20160 })
  cutoffMinutes: number;

  @Prop({ required: true, default: true })
  isActive: boolean;

  @Prop({ default: '', maxlength: 200 })
  note: string;
}

export const DeliveryCapacityRuleSchema = SchemaFactory.createForClass(
  DeliveryCapacityRule,
);
tenantScoped(DeliveryCapacityRuleSchema, { indexTenantId: false });

DeliveryCapacityRuleSchema.index({ tenantId: 1, kind: 1, date: 1, isActive: 1 });
DeliveryCapacityRuleSchema.index({
  tenantId: 1,
  kind: 1,
  weekday: 1,
  isActive: 1,
});
