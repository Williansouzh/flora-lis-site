import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';

export type ThrottleBucketDocument = HydratedDocument<ThrottleBucket>;

/**
 * Janela de rate limit compartilhada por todas as réplicas da API.
 *
 * `key` já chega como SHA-256 do Nest Throttler; a coleção não persiste IP,
 * tenant, rota ou conta em texto claro. `cleanupAt` é removido por TTL.
 */
@Schema({
  collection: 'throttle_buckets',
  versionKey: false,
})
export class ThrottleBucket {
  @Prop({ required: true })
  key: string;

  @Prop({ required: true, min: 0 })
  totalHits: number;

  @Prop({ required: true })
  expiresAt: Date;

  @Prop({ type: Date, default: null })
  blockedUntil?: Date | null;

  @Prop({ required: true })
  cleanupAt: Date;
}

export const ThrottleBucketSchema =
  SchemaFactory.createForClass(ThrottleBucket);
ThrottleBucketSchema.index({ key: 1 }, { unique: true });
ThrottleBucketSchema.index({ cleanupAt: 1 }, { expireAfterSeconds: 0 });
