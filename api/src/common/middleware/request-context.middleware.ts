import { Injectable, Logger, NestMiddleware } from '@nestjs/common';
import type { NextFunction, Request, Response } from 'express';
import {
  resolveRequestId,
  runWithRequestContext,
} from 'src/common/request-context';
import { OperationalMetricsService } from 'src/modules/observability/operational-metrics.service';

export interface ObservedRequest extends Request {
  requestId?: string;
  tenantSlug?: string;
  tenantPlan?: string;
}

const UNOBSERVED_PATHS = new Set([
  '/api/health',
  '/api/health/live',
  '/api/health/ready',
  '/api/v1/health',
  '/api/v1/health/live',
  '/api/v1/health/ready',
  '/api/operations/metrics',
  '/api/v1/operations/metrics',
]);

@Injectable()
export class RequestContextMiddleware implements NestMiddleware {
  private readonly logger = new Logger('HTTP');

  constructor(private readonly metrics: OperationalMetricsService) {}

  use(req: ObservedRequest, res: Response, next: NextFunction): void {
    const requestId = resolveRequestId(req.get('x-request-id'));
    const startedAt = process.hrtime.bigint();
    const rawPath = req.originalUrl.split('?')[0];
    const observed = !UNOBSERVED_PATHS.has(rawPath);

    req.requestId = requestId;
    res.setHeader('X-Request-ID', requestId);
    if (observed) this.metrics.requestStarted();

    let completed = false;
    const complete = (): void => {
      if (completed) return;
      completed = true;
      if (!observed) return;

      const durationMs =
        Number(process.hrtime.bigint() - startedAt) / 1_000_000;
      const aborted = !res.writableEnded;
      const statusCode = aborted ? 499 : res.statusCode;
      const route = normalizeRoute(rawPath);

      this.metrics.requestCompleted(
        req.method,
        route,
        statusCode,
        durationMs,
      );
      this.logger.log({
        event: 'http_request_completed',
        requestId,
        method: req.method,
        route,
        statusCode,
        durationMs: Number(durationMs.toFixed(2)),
        tenant: req.tenantSlug ?? 'none',
        tenantPlan: req.tenantPlan ?? 'none',
        aborted,
      });
    };

    res.once('finish', complete);
    res.once('close', complete);
    runWithRequestContext(requestId, next);
  }
}

/**
 * Fallback independente do roteador e sem query string. IDs comuns e tokens
 * longos são colapsados para impedir uma série temporal por recurso.
 */
export function normalizeRoute(path: string): string {
  return (
    path
      .replace(/\/[a-f\d]{24}(?=\/|$)/gi, '/:id')
      .replace(
        /\/[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}(?=\/|$)/gi,
        '/:id',
      )
      .replace(/\/\d+(?=\/|$)/g, '/:id')
      .replace(/\/[A-Za-z0-9_-]{32,}(?=\/|$)/g, '/:token') || '/'
  );
}
