import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';

export type CronLockDocument = HydratedDocument<CronLock>;

/**
 * Lease de execução de cron compartilhado por todas as réplicas da API.
 *
 * Cada cron com efeito colateral não-idempotente (e-mail, downgrade) adquire o
 * lock com o seu `name` antes de rodar; o índice único em `name` resolve a
 * corrida do primeiro upsert e garante que só uma réplica execute cada tick.
 * O conjunto de nomes é pequeno e fixo — não há TTL de limpeza; `leaseUntil` no
 * passado marca o lock como livre.
 */
@Schema({
  collection: 'cron_locks',
  versionKey: false,
})
export class CronLock {
  @Prop({ required: true })
  name: string;

  /** Identidade da réplica que detém o lease (pid + uuid do processo). */
  @Prop({ required: true })
  owner: string;

  /** Enquanto no futuro, o lock está tomado; no passado, está livre. */
  @Prop({ required: true })
  leaseUntil: Date;
}

export const CronLockSchema = SchemaFactory.createForClass(CronLock);
CronLockSchema.index({ name: 1 }, { unique: true });
