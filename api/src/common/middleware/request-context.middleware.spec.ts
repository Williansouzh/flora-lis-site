import { EventEmitter } from 'node:events';
import { Logger } from '@nestjs/common';
import type { NextFunction, Response } from 'express';
import { currentRequestId } from '../request-context';
import type { OperationalMetricsService } from '../../modules/observability/operational-metrics.service';
import {
  normalizeRoute,
  type ObservedRequest,
  RequestContextMiddleware,
} from './request-context.middleware';

function response() {
  const emitter = new EventEmitter() as EventEmitter & {
    setHeader: jest.Mock;
    statusCode: number;
    writableEnded: boolean;
  };
  emitter.setHeader = jest.fn();
  emitter.statusCode = 200;
  emitter.writableEnded = true;
  return emitter;
}

function request(overrides: Partial<ObservedRequest> = {}): ObservedRequest {
  return {
    method: 'GET',
    originalUrl: '/api/orders/507f1f77bcf86cd799439011?email=secret@example.com',
    get: jest.fn().mockReturnValue('edge-request-1'),
    tenantSlug: 'flora',
    tenantPlan: 'pro',
    ...overrides,
  } as unknown as ObservedRequest;
}

function build() {
  const metrics = {
    requestStarted: jest.fn(), requestCompleted: jest.fn(),
  } as unknown as OperationalMetricsService;
  const middleware = new RequestContextMiddleware(metrics);
  return { middleware, metrics };
}

describe('RequestContextMiddleware', () => {
  beforeEach(() => {
    jest.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);
  });

  afterEach(() => jest.restoreAllMocks());

  it('propaga correlação, mede e registra rota normalizada sem query/PII', () => {
    const { middleware, metrics } = build();
    const req = request();
    const res = response();
    const next: NextFunction = jest.fn(() => {
      expect(currentRequestId()).toBe('edge-request-1');
    });

    middleware.use(req, res as unknown as Response, next);
    res.emit('finish');
    res.emit('close');

    expect(req.requestId).toBe('edge-request-1');
    expect(res.setHeader).toHaveBeenCalledWith('X-Request-ID', 'edge-request-1');
    expect(metrics.requestStarted).toHaveBeenCalledTimes(1);
    expect(metrics.requestCompleted).toHaveBeenCalledWith(
      'GET', '/api/orders/:id', 200, expect.any(Number),
    );
    expect(metrics.requestCompleted).toHaveBeenCalledTimes(1);
    expect(Logger.prototype.log).toHaveBeenCalledWith(expect.objectContaining({
      route: '/api/orders/:id', tenant: 'flora', tenantPlan: 'pro', aborted: false,
    }));
    expect(JSON.stringify((Logger.prototype.log as jest.Mock).mock.calls))
      .not.toContain('secret@example.com');
  });

  it('classifica conexão fechada antes da resposta como 499', () => {
    const { middleware, metrics } = build();
    const res = response();
    res.writableEnded = false;

    middleware.use(request({ method: 'POST' }), res as unknown as Response, jest.fn());
    res.emit('close');

    expect(metrics.requestCompleted).toHaveBeenCalledWith(
      'POST', '/api/orders/:id', 499, expect.any(Number),
    );
    expect(Logger.prototype.log).toHaveBeenCalledWith(
      expect.objectContaining({ statusCode: 499, aborted: true }),
    );
  });

  it.each([
    '/api/health',
    '/api/v1/health/ready',
    '/api/operations/metrics',
  ])('não cria autorreferência métrica para %s', (originalUrl) => {
    const { middleware, metrics } = build();
    const res = response();

    middleware.use(request({ originalUrl }), res as unknown as Response, jest.fn());
    res.emit('finish');

    expect(metrics.requestStarted).not.toHaveBeenCalled();
    expect(metrics.requestCompleted).not.toHaveBeenCalled();
    expect(Logger.prototype.log).not.toHaveBeenCalled();
  });

  it('gera ID seguro quando o cabeçalho recebido permite log injection', () => {
    const { middleware } = build();
    const req = request({ get: jest.fn().mockReturnValue('id\nforjado') });
    const res = response();

    middleware.use(req, res as unknown as Response, jest.fn());
    expect(req.requestId).toMatch(/^[0-9a-f-]{36}$/);
    expect(req.requestId).not.toContain('\n');
  });
});

describe('normalizeRoute', () => {
  it.each([
    ['/orders/507f1f77bcf86cd799439011', '/orders/:id'],
    ['/jobs/8f2c9dd4-7938-4c8d-85e3-cfb44a8177bc', '/jobs/:id'],
    ['/orders/123/items/9', '/orders/:id/items/:id'],
    [`/reset/${'a'.repeat(64)}`, '/reset/:token'],
    ['', '/'],
  ])('normaliza %s', (path, expected) => {
    expect(normalizeRoute(path)).toBe(expected);
  });
});
