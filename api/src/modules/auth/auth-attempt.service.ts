import { createHmac } from 'node:crypto';
import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectModel } from '@nestjs/mongoose';
import type { Model } from 'mongoose';
import { normalizeClientIp } from 'src/common/rate-limit/client-tracker';
import { currentTenantId } from 'src/common/tenant-context';
import { OperationalMetricsService } from '../observability/operational-metrics.service';
import { AccountLockedException } from './account-locked.exception';
import {
  AuthAttempt,
  type AuthAttemptDocument,
} from './schemas/auth-attempt.schema';

type AuthScope = 'admin-password' | 'customer-password';

interface AttemptBucket {
  key: string;
  groupKey: string;
  failures: number;
  windowStartedAt: Date;
  lockedUntil?: Date | null;
  cleanupAt: Date;
}

interface LockPolicy {
  thresholds: Array<{ failures: number; durationMs: number }>;
}

const ATTEMPT_WINDOW_MS = 24 * 60 * 60 * 1000;
const CLEANUP_AFTER_MS = 26 * 60 * 60 * 1000;

const ACCOUNT_IP_POLICY: LockPolicy = {
  thresholds: [
    { failures: 8, durationMs: 60 * 60 * 1000 },
    { failures: 7, durationMs: 15 * 60 * 1000 },
    { failures: 6, durationMs: 5 * 60 * 1000 },
    { failures: 5, durationMs: 60 * 1000 },
  ],
};

const ACCOUNT_POLICY: LockPolicy = {
  thresholds: [
    { failures: 30, durationMs: 60 * 60 * 1000 },
    { failures: 20, durationMs: 15 * 60 * 1000 },
    { failures: 15, durationMs: 5 * 60 * 1000 },
    { failures: 10, durationMs: 60 * 1000 },
  ],
};

@Injectable()
export class AuthAttemptService {
  private readonly logger = new Logger(AuthAttemptService.name);
  private readonly hmacSecret: string;

  constructor(
    private readonly config: ConfigService,
    private readonly metrics: OperationalMetricsService,
    @InjectModel(AuthAttempt.name)
    private readonly model: Model<AuthAttemptDocument>,
  ) {
    this.hmacSecret = this.config.get<string>('authSecret') as string;
  }

  async assertAllowed(
    scope: AuthScope,
    email: string,
    clientIp: string | undefined,
  ): Promise<void> {
    const keys = this.keys(scope, email, clientIp);
    const buckets = await this.model
      .find({ key: { $in: keys } })
      .select({ lockedUntil: 1 })
      .lean()
      .exec();
    const now = Date.now();
    const activeLocks = buckets
      .map((bucket) => bucket.lockedUntil?.getTime() ?? 0)
      .filter((lockedUntil) => lockedUntil > now);
    if (activeLocks.length === 0) return;

    const retryAfterSeconds = Math.max(
      1,
      Math.ceil((Math.max(...activeLocks) - now) / 1000),
    );
    throw new AccountLockedException(retryAfterSeconds);
  }

  async recordFailure(
    scope: AuthScope,
    email: string,
    clientIp: string | undefined,
  ): Promise<void> {
    const [accountKey, accountIpKey] = this.keys(scope, email, clientIp);
    const [account, accountIp] = await Promise.all([
      this.increment(accountKey, accountKey, ACCOUNT_POLICY),
      this.increment(accountIpKey, accountKey, ACCOUNT_IP_POLICY),
    ]);

    const newlyLocked = [account, accountIp].some(
      (bucket) =>
        Boolean(bucket.lockedUntil) &&
        bucket.lockedUntil!.getTime() > Date.now(),
    );
    if (newlyLocked) {
      this.metrics.authLockoutTriggered();
      // Sem email/IP: apenas dimensão e tenant para permitir alerta sem PII.
      this.logger.warn({
        event: 'auth_lockout_triggered',
        scope,
        tenantId: currentTenantId() ?? 'platform',
      });
    }
  }

  async clear(
    scope: AuthScope,
    email: string,
    clientIp: string | undefined,
  ): Promise<void> {
    const [accountKey] = this.keys(scope, email, clientIp);
    await this.model
      .deleteMany({ groupKey: accountKey })
      .exec();
  }

  private keys(
    scope: AuthScope,
    email: string,
    clientIp: string | undefined,
  ): [string, string] {
    const tenant = currentTenantId() ?? 'platform';
    const account = email.toLowerCase().trim();
    const ip = normalizeClientIp(clientIp);
    return [
      this.digest(`${tenant}|${scope}|${account}`),
      this.digest(`${tenant}|${scope}|${account}|${ip}`),
    ];
  }

  private digest(value: string): string {
    return createHmac('sha256', this.hmacSecret).update(value).digest('hex');
  }

  private async increment(
    key: string,
    groupKey: string,
    policy: LockPolicy,
  ): Promise<AttemptBucket> {
    const now = new Date();
    const cutoff = new Date(now.getTime() - ATTEMPT_WINDOW_MS);
    const cleanupAt = new Date(now.getTime() + CLEANUP_AFTER_MS);

    const durationExpression = {
      $switch: {
        branches: policy.thresholds.map((threshold) => ({
          case: { $gte: ['$_nextFailures', threshold.failures] },
          then: threshold.durationMs,
        })),
        default: 0,
      },
    };

    const pipeline = [
      {
        $set: {
          _windowActive: { $gt: ['$windowStartedAt', cutoff] },
        },
      },
      {
        $set: {
          _nextFailures: {
            $add: [
              {
                $cond: [
                  '$_windowActive',
                  { $ifNull: ['$failures', 0] },
                  0,
                ],
              },
              1,
            ],
          },
        },
      },
      {
        $set: {
          key,
          groupKey,
          failures: '$_nextFailures',
          windowStartedAt: {
            $cond: ['$_windowActive', '$windowStartedAt', now],
          },
          _lockDurationMs: durationExpression,
          cleanupAt,
        },
      },
      {
        $set: {
          lockedUntil: {
            $cond: [
              { $gt: ['$_lockDurationMs', 0] },
              { $toDate: { $add: [now.getTime(), '$_lockDurationMs'] } },
              null,
            ],
          },
        },
      },
      {
        $unset: ['_windowActive', '_nextFailures', '_lockDurationMs'],
      },
    ];

    try {
      return await this.updateBucket(key, pipeline, true);
    } catch (error) {
      if (!isDuplicateKey(error)) throw error;
      return this.updateBucket(key, pipeline, false);
    }
  }

  private async updateBucket(
    key: string,
    pipeline: object[],
    upsert: boolean,
  ): Promise<AttemptBucket> {
    const bucket = (await this.model.collection.findOneAndUpdate(
      { key },
      pipeline,
      { upsert, returnDocument: 'after' },
    )) as AttemptBucket | null;
    if (!bucket) {
      throw new Error('Não foi possível persistir a tentativa de autenticação.');
    }
    return bucket;
  }
}

function isDuplicateKey(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    (error as { code?: unknown }).code === 11_000
  );
}
