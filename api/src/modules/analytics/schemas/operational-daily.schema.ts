import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Schema as MongooseSchema } from 'mongoose';
import { baseToJSON } from 'src/common/schema.helpers';
import { tenantScoped } from 'src/common/tenant-scope.plugin';
import {
  OPERATIONAL_METRICS,
  type Counters,
  type OperationalMetric,
} from '../operational-metrics.taxonomy';

export type OperationalDailyDocument = HydratedDocument<OperationalDaily>;

/**
 * Um dia de uma métrica, por loja e dimensão. Só contadores: a taxa é
 * calculada na leitura, e reconstruir um dia nunca contradiz um número já
 * mostrado em outro.
 */
@Schema({
  collection: 'operationaldaily',
  timestamps: true,
  toJSON: baseToJSON,
})
export class OperationalDaily {
  /** Dia local da loja (America/Sao_Paulo), YYYY-MM-DD. */
  @Prop({ required: true })
  date: string;

  @Prop({ required: true, enum: OPERATIONAL_METRICS })
  metric: OperationalMetric;

  /**
   * Recorte categórico; `''` é o total da loja. Nunca identifica pessoa.
   * Não é `required`: no Mongoose, string vazia reprova em `required`, e o
   * total da loja é exatamente a dimensão vazia.
   */
  @Prop({ type: String, default: '' })
  dimension: string;

  @Prop({ type: MongooseSchema.Types.Mixed, required: true, default: {} })
  counters: Counters;
}

export const OperationalDailySchema =
  SchemaFactory.createForClass(OperationalDaily);
tenantScoped(OperationalDailySchema);

OperationalDailySchema.index(
  { tenantId: 1, metric: 1, date: 1, dimension: 1 },
  { unique: true },
);
