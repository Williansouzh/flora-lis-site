import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';

export type AuthAttemptDocument = HydratedDocument<AuthAttempt>;

/**
 * Bucket anti-credential-stuffing. A chave é HMAC de
 * tenant+fluxo+conta(+IP), portanto a coleção não vira um cadastro paralelo de
 * e-mails ou endereços de rede.
 */
@Schema({
  collection: 'auth_attempts',
  versionKey: false,
})
export class AuthAttempt {
  @Prop({ required: true })
  key: string;

  /** HMAC da conta, comum aos buckets globais e por IP. */
  @Prop({ required: true })
  groupKey: string;

  @Prop({ required: true, min: 0 })
  failures: number;

  @Prop({ required: true })
  windowStartedAt: Date;

  @Prop({ type: Date, default: null })
  lockedUntil?: Date | null;

  @Prop({ required: true })
  cleanupAt: Date;
}

export const AuthAttemptSchema = SchemaFactory.createForClass(AuthAttempt);
AuthAttemptSchema.index({ key: 1 }, { unique: true });
AuthAttemptSchema.index({ groupKey: 1 });
AuthAttemptSchema.index({ cleanupAt: 1 }, { expireAfterSeconds: 0 });
