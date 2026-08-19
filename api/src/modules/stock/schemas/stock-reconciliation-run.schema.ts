import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';
import { baseToJSON } from 'src/common/schema.helpers';
import { tenantScoped } from 'src/common/tenant-scope.plugin';

export const RECONCILIATION_RUN_STATES = [
  'pending',
  'running',
  'completed',
  'failed',
] as const;
export type ReconciliationRunState =
  (typeof RECONCILIATION_RUN_STATES)[number];

export const RECONCILIATION_TRIGGERS = ['user', 'schedule'] as const;
export type ReconciliationTrigger = (typeof RECONCILIATION_TRIGGERS)[number];

export type StockReconciliationRunDocument =
  HydratedDocument<StockReconciliationRun>;

/**
 * Uma varredura de conferência de estoque. Read-only por definição: a run
 * compara e registra, nunca corrige — reparo automático de saldo é decisão de
 * negócio, não efeito colateral de um job (D-011).
 *
 * O progresso fica no próprio documento (`cursor`), então uma varredura grande
 * atravessa vários ticks sem refazer o que já conferiu e sem segurar lease
 * por minutos.
 */
@Schema({
  collection: 'stockreconciliationruns',
  timestamps: true,
  toJSON: baseToJSON,
})
export class StockReconciliationRun {
  @Prop({ required: true, enum: RECONCILIATION_RUN_STATES, default: 'pending' })
  state: ReconciliationRunState;

  @Prop({ required: true, enum: RECONCILIATION_TRIGGERS })
  trigger: ReconciliationTrigger;

  /** Id do usuário que pediu a conferência; vazio quando é agendada. */
  @Prop({ default: '' })
  requestedBy: string;

  /** Último item conferido: a varredura continua daqui no próximo lote. */
  @Prop({ type: String, default: null })
  cursor: string | null;

  @Prop({ required: true, default: 0, min: 0 })
  itemsChecked: number;

  @Prop({ required: true, default: 0, min: 0 })
  discrepanciesFound: number;

  @Prop({ required: true, default: 0, min: 0 })
  attempts: number;

  @Prop({ type: Date, default: null })
  leaseUntil: Date | null;

  @Prop({ type: Date, default: null })
  startedAt: Date | null;

  @Prop({ type: Date, default: null })
  finishedAt: Date | null;

  /** Mensagem sanitizada da última falha. */
  @Prop({ default: '', maxlength: 500 })
  lastError: string;

  createdAt: Date;
}

export const StockReconciliationRunSchema = SchemaFactory.createForClass(
  StockReconciliationRun,
);
tenantScoped(StockReconciliationRunSchema, { indexTenantId: false });

StockReconciliationRunSchema.index({ tenantId: 1, createdAt: -1 });
StockReconciliationRunSchema.index({ tenantId: 1, state: 1, leaseUntil: 1 });
/** Retenção: conferência é diagnóstico, não fato contábil. */
StockReconciliationRunSchema.index(
  { finishedAt: 1 },
  {
    expireAfterSeconds: 90 * 24 * 60 * 60,
    partialFilterExpression: { finishedAt: { $type: 'date' } },
  },
);
