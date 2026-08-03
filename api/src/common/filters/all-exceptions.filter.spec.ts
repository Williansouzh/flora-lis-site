import {
  BadRequestException,
  HttpException,
  InternalServerErrorException,
  Logger,
  type ArgumentsHost,
} from '@nestjs/common';
import * as Sentry from '@sentry/node';
import { AccountLockedException } from '../../modules/auth/account-locked.exception';
import { runWithRequestContext } from '../request-context';
import { runWithTenant } from '../tenant-context';
import { AllExceptionsFilter } from './all-exceptions.filter';

jest.mock('@sentry/node', () => ({
  withScope: jest.fn(),
  captureException: jest.fn(),
}));

type RequestShape = {
  method: string;
  originalUrl: string;
  url: string;
  route?: { path?: string };
};

function harness(requestOverrides: Partial<RequestShape> = {}) {
  const request: RequestShape = {
    method: 'GET',
    originalUrl: '/api/products',
    url: '/api/products',
    ...requestOverrides,
  };
  const setHeader = jest.fn();
  const json = jest.fn();
  const status = jest.fn().mockReturnValue({ json });
  const response = { setHeader, status, json };
  const host = {
    switchToHttp: () => ({
      getRequest: () => request,
      getResponse: () => response,
    }),
  } as unknown as ArgumentsHost;
  return { host, request, response, setHeader, status, json };
}

function installSentryScope(scope: unknown): void {
  const withScopeMock = Sentry.withScope as unknown as jest.Mock;
  withScopeMock.mockImplementation((...args: unknown[]) => {
    const callback = args.at(-1) as (activeScope: unknown) => unknown;
    return callback(scope);
  });
}

describe('AllExceptionsFilter', () => {
  const originalDsn = process.env.SENTRY_DSN;

  beforeEach(() => {
    jest.clearAllMocks();
    delete process.env.SENTRY_DSN;
    jest.spyOn(Logger.prototype, 'error').mockImplementation();
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  afterAll(() => {
    if (originalDsn === undefined) delete process.env.SENTRY_DSN;
    else process.env.SENTRY_DSN = originalDsn;
  });

  it('formats class-validator issues in the v1 contract', () => {
    const { host, status, json, setHeader } = harness({
      originalUrl: '/api/v1/orders',
      url: '/api/v1/orders',
    });

    new AllExceptionsFilter().catch(
      new BadRequestException({ message: ['name must be a string'] }),
      host,
    );

    expect(status).toHaveBeenCalledWith(400);
    expect(json).toHaveBeenCalledWith({
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Dados inválidos.',
        issues: ['name must be a string'],
      },
      meta: expect.objectContaining({ version: '1' }),
    });
    expect(setHeader).toHaveBeenCalledWith('X-API-Version', '1');
  });

  it('preserves a safe HTTP message and correlation in the legacy contract', () => {
    const { host, status, json, setHeader } = harness();

    runWithRequestContext('request-1', () =>
      new AllExceptionsFilter().catch(new HttpException('Teapot', 418), host),
    );

    expect(status).toHaveBeenCalledWith(418);
    expect(json).toHaveBeenCalledWith({
      statusCode: 418,
      error: 'Teapot',
      message: 'Teapot',
      requestId: 'request-1',
    });
    expect(setHeader).toHaveBeenCalledWith('Deprecation', 'true');
  });

  it('uses an object HTTP message when available', () => {
    const { host, json } = harness();

    new AllExceptionsFilter().catch(
      new BadRequestException({ message: 'Payload recusado.' }),
      host,
    );

    expect(json).toHaveBeenCalledWith(
      expect.objectContaining({ error: 'Payload recusado.' }),
    );
  });

  it('keeps validation issues in the legacy compatibility body', () => {
    const { host, json } = harness();

    new AllExceptionsFilter().catch(
      new BadRequestException({ message: ['email must be valid'] }),
      host,
    );

    expect(json).toHaveBeenCalledWith(
      expect.objectContaining({
        message: 'Dados inválidos.',
        issues: ['email must be valid'],
      }),
    );
  });

  it('does not expose arbitrary fields from an HTTP exception', () => {
    const { host, json } = harness();

    new AllExceptionsFilter().catch(
      new BadRequestException({ token: 'secret', stack: 'internal' }),
      host,
    );

    expect(json).toHaveBeenCalledWith({
      statusCode: 400,
      error: 'Erro interno do servidor.',
      message: 'Erro interno do servidor.',
    });
  });

  it('redacts an unexpected error and skips Sentry without a DSN', () => {
    const { host, status, json } = harness();
    const failure = new Error('database password=secret');

    new AllExceptionsFilter().catch(failure, host);

    expect(Logger.prototype.error).toHaveBeenCalledWith(
      failure.message,
      failure.stack,
    );
    expect(status).toHaveBeenCalledWith(500);
    expect(json).toHaveBeenCalledWith({
      statusCode: 500,
      error: 'Erro interno do servidor.',
      message: 'Erro interno do servidor.',
    });
    expect(Sentry.withScope).not.toHaveBeenCalled();
  });

  it('publishes Retry-After for adaptive lockout', () => {
    const { host, status, setHeader } = harness();

    new AllExceptionsFilter().catch(new AccountLockedException(37), host);

    expect(status).toHaveBeenCalledWith(429);
    expect(setHeader).toHaveBeenCalledWith('Retry-After', 37);
  });

  it('reports server errors with tenant, route and request correlation', () => {
    process.env.SENTRY_DSN = 'https://public@example.invalid/1';
    const scope = {
      setTag: jest.fn(),
      setContext: jest.fn(),
    };
    installSentryScope(scope);
    const { host } = harness({
      method: 'POST',
      originalUrl: '/api/v1/orders',
      url: '/api/v1/orders?debug=false',
      route: { path: '/api/v1/orders' },
    });
    const failure = new InternalServerErrorException('safe public message');

    runWithTenant(
      { tenantId: 'tenant-1', slug: 'flora', name: 'Flora', plan: 'pro' },
      () =>
        runWithRequestContext('request-2', () =>
          new AllExceptionsFilter().catch(failure, host),
        ),
    );

    expect(scope.setTag.mock.calls).toEqual(
      expect.arrayContaining([
        ['tenant', 'flora'],
        ['tenant_plan', 'pro'],
        ['route', 'POST /api/v1/orders'],
        ['request_id', 'request-2'],
      ]),
    );
    expect(scope.setContext).toHaveBeenCalledWith('tenant', {
      slug: 'flora',
      plan: 'pro',
    });
    expect(scope.setContext).toHaveBeenCalledWith('request', {
      requestId: 'request-2',
    });
    expect(Sentry.captureException).toHaveBeenCalledWith(failure);
  });

  it('marks platform errors without inventing tenant or request context', () => {
    process.env.SENTRY_DSN = 'https://public@example.invalid/1';
    const scope = {
      setTag: jest.fn(),
      setContext: jest.fn(),
    };
    installSentryScope(scope);
    const { host } = harness({
      method: 'GET',
      originalUrl: '/api/v1/health',
      url: '/api/v1/health',
    });

    new AllExceptionsFilter().catch(new Error('failure'), host);

    expect(scope.setTag).toHaveBeenCalledWith('tenant', 'none');
    expect(scope.setTag).toHaveBeenCalledWith('route', 'GET /api/v1/health');
    expect(scope.setTag).not.toHaveBeenCalledWith('request_id', expect.anything());
    expect(scope.setContext).not.toHaveBeenCalled();
  });

  it('reports non-Error throwables without logging their content', () => {
    process.env.SENTRY_DSN = 'https://public@example.invalid/1';
    installSentryScope({ setTag: jest.fn(), setContext: jest.fn() });
    const { host } = harness();

    new AllExceptionsFilter().catch({ password: 'secret' }, host);

    expect(Logger.prototype.error).not.toHaveBeenCalled();
    expect(Sentry.captureException).toHaveBeenCalledWith({ password: 'secret' });
  });
});
