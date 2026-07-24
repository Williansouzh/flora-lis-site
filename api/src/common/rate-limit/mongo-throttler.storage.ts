import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import type { ThrottlerStorage } from '@nestjs/throttler';
import type { Model } from 'mongoose';
import {
  ThrottleBucket,
  type ThrottleBucketDocument,
} from './schemas/throttle-bucket.schema';

interface StoredThrottleBucket {
  key: string;
  totalHits: number;
  expiresAt: Date;
  blockedUntil?: Date | null;
  cleanupAt: Date;
}

/**
 * Fixed-window distribuído com bloqueio atômico.
 *
 * A pipeline inteira roda dentro de um único `findOneAndUpdate`: duas
 * réplicas concorrentes não conseguem ler o mesmo contador e sobrescrever o
 * incremento da outra. O índice único resolve a corrida do primeiro upsert.
 */
@Injectable()
export class MongoThrottlerStorage implements ThrottlerStorage {
  constructor(
    @InjectModel(ThrottleBucket.name)
    private readonly model: Model<ThrottleBucketDocument>,
  ) {}

  async increment(
    key: string,
    ttl: number,
    limit: number,
    blockDuration: number,
    _throttlerName: string,
  ): Promise<{
    totalHits: number;
    timeToExpire: number;
    isBlocked: boolean;
    timeToBlockExpire: number;
  }> {
    const now = new Date();
    const windowExpiresAt = new Date(now.getTime() + ttl);
    const blockExpiresAt = new Date(now.getTime() + blockDuration);
    const cleanupAt = new Date(
      now.getTime() + Math.max(ttl, blockDuration) + 60_000,
    );

    const pipeline = [
      {
        $set: {
          _windowActive: { $gt: ['$expiresAt', now] },
          _blockActive: { $gt: ['$blockedUntil', now] },
        },
      },
      {
        $set: {
          _hitsBeforeRequest: {
            $cond: ['$_windowActive', { $ifNull: ['$totalHits', 0] }, 0],
          },
        },
      },
      {
        $set: {
          key,
          totalHits: {
            $cond: [
              '$_blockActive',
              '$_hitsBeforeRequest',
              { $add: ['$_hitsBeforeRequest', 1] },
            ],
          },
          expiresAt: {
            $cond: ['$_windowActive', '$expiresAt', windowExpiresAt],
          },
        },
      },
      {
        $set: {
          blockedUntil: {
            $cond: [
              '$_blockActive',
              '$blockedUntil',
              {
                $cond: [
                  { $gt: ['$totalHits', limit] },
                  blockExpiresAt,
                  null,
                ],
              },
            ],
          },
          cleanupAt,
        },
      },
      { $unset: ['_windowActive', '_blockActive', '_hitsBeforeRequest'] },
    ];

    let bucket: StoredThrottleBucket | null;
    try {
      bucket = (await this.model.collection.findOneAndUpdate(
        { key },
        pipeline,
        { upsert: true, returnDocument: 'after' },
      )) as StoredThrottleBucket | null;
    } catch (error) {
      if (!isDuplicateKey(error)) throw error;
      // Outra réplica ganhou o primeiro upsert. Reexecutar sem upsert aplica o
      // incremento ao documento vencedor, sem perder a tentativa atual.
      bucket = (await this.model.collection.findOneAndUpdate(
        { key },
        pipeline,
        { upsert: false, returnDocument: 'after' },
      )) as StoredThrottleBucket | null;
    }

    if (!bucket) {
      throw new Error('Não foi possível persistir o contador de rate limit.');
    }

    const blockedUntil = bucket.blockedUntil?.getTime() ?? 0;
    return {
      totalHits: bucket.totalHits,
      timeToExpire: secondsUntil(bucket.expiresAt, now),
      isBlocked: blockedUntil > now.getTime(),
      timeToBlockExpire: Math.max(
        0,
        Math.ceil((blockedUntil - now.getTime()) / 1000),
      ),
    };
  }
}

function secondsUntil(date: Date, now: Date): number {
  return Math.max(0, Math.ceil((date.getTime() - now.getTime()) / 1000));
}

function isDuplicateKey(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    (error as { code?: unknown }).code === 11_000
  );
}
