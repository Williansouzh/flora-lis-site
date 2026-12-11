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
import { runWithTenant, TenantContextMissingError } from '../tenant-context';
import { AllExceptionsFilter } from './all-exceptions.filter';
import { invalid, validationFailed } from '../errors/domain.exception';
import { tenantStoreFixture } from 'src/common/tenant-context.fixture';

jest.mock('@sentry/node', () => ({
  withScope: jest.fn(),
  captureException: jest.fn(),
}));

type RequestShape = {
  method: string;
  originalUrl: string;
  url: string;
  route?: { path?: string };
  headers?: Record<string, string>;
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
      tenantStoreFixture({ tenantId: 'tenant-1', slug: 'flora', name: 'Flora', plan: 'pro' }),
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

  /*
   * T8/T9 — o contrato de erro e a rede de segurança da migração incremental.
   *
   * As duas metades importam juntas: uma DomainException precisa emitir o seu
   * código semântico, E uma exceção ainda NÃO migrada precisa continuar
   * emitindo exatamente o que emitia antes. É a segunda que garante que os
   * ~386 throws existentes podem migrar um a um, sem sincronizar deploys.
   */
  describe('código de erro no envelope v1', () => {
    const v1 = { originalUrl: '/api/v1/coupons/validate' };

    it('usa o código semântico de uma DomainException', () => {
      const { host, json } = harness(v1);

      new AllExceptionsFilter().catch(
        invalid('COUPON_EXPIRED', 'Cupom expirado.', {
          expiresAt: '2026-08-14T02:59:59.000Z',
        }),
        host,
      );

      expect(json).toHaveBeenCalledWith(
        expect.objectContaining({
          error: expect.objectContaining({
            code: 'COUPON_EXPIRED',
            message: 'Cupom expirado.',
            params: { expiresAt: '2026-08-14T02:59:59.000Z' },
          }),
        }),
      );
    });

    it('omite params quando a exceção não os traz', () => {
      const { host, json } = harness(v1);

      new AllExceptionsFilter().catch(
        invalid('COUPON_EXHAUSTED', 'Cupom esgotado.'),
        host,
      );

      const body = json.mock.calls[0][0] as { error: Record<string, unknown> };
      expect(body.error.code).toBe('COUPON_EXHAUSTED');
      expect(body.error).not.toHaveProperty('params');
    });

    it('propaga issues estruturadas de validação', () => {
      const { host, json } = harness(v1);

      new AllExceptionsFilter().catch(
        validationFailed([
          { field: 'password', constraint: 'minLength', params: { min: 12 } },
        ]),
        host,
      );

      expect(json).toHaveBeenCalledWith(
        expect.objectContaining({
          error: expect.objectContaining({
            code: 'VALIDATION_FAILED',
            issues: [
              { field: 'password', constraint: 'minLength', params: { min: 12 } },
            ],
          }),
        }),
      );
    });

    it('PRESERVA o código derivado para exceções ainda não migradas', () => {
      const { host, json } = harness(v1);

      // Um NotFoundException cru, como os que ainda existem pelo código.
      new AllExceptionsFilter().catch(
        new HttpException('Cupom não encontrado.', 404),
        host,
      );

      expect(json).toHaveBeenCalledWith(
        expect.objectContaining({
          error: expect.objectContaining({
            code: 'NOT_FOUND',
            message: 'Cupom não encontrado.',
          }),
        }),
      );
    });

    it('ignora um code que não seja string no corpo da exceção', () => {
      const { host, json } = harness(v1);

      new AllExceptionsFilter().catch(
        new HttpException({ code: 42, message: 'Estranho.' }, 400),
        host,
      );

      const body = json.mock.calls[0][0] as { error: { code: string } };
      expect(body.error.code).toBe('VALIDATION_ERROR');
    });

    it('não vaza code nem params nas rotas legadas', () => {
      const { host, json } = harness({ originalUrl: '/api/coupons/validate' });

      new AllExceptionsFilter().catch(
        invalid('COUPON_EXPIRED', 'Cupom expirado.', { expiresAt: 'x' }),
        host,
      );

      const body = json.mock.calls[0][0] as Record<string, unknown>;
      expect(body).toMatchObject({ statusCode: 400, error: 'Cupom expirado.' });
      expect(body).not.toHaveProperty('code');
      expect(body).not.toHaveProperty('params');
    });
  });

  describe('host que não é loja', () => {
    it('responde 404 "Loja não encontrada" quando a query não tem loja no contexto', () => {
      process.env.SENTRY_DSN = 'https://example.invalid/1';
      const warn = jest.spyOn(Logger.prototype, 'warn').mockImplementation();
      const { host, status, json } = harness({
        originalUrl: '/api/v1/settings',
        url: '/api/v1/settings',
        headers: { 'x-tenant-host': 'loja-removida.floruna.com.br' },
      });

      new AllExceptionsFilter().catch(new TenantContextMissingError('findOne'), host);

      expect(status).toHaveBeenCalledWith(404);
      expect(json).toHaveBeenCalledWith({
        error: { code: 'NOT_FOUND', message: 'Loja não encontrada.' },
        meta: expect.objectContaining({ version: '1' }),
      });
      expect(warn).toHaveBeenCalledWith(expect.stringContaining('loja-removida.floruna.com.br'));
      expect(Logger.prototype.error).not.toHaveBeenCalled();
      expect(Sentry.withScope).not.toHaveBeenCalled();
    });

    it.each([
      ['usa o Host quando o BFF não manda x-tenant-host', { host: 'ip-da-vps' }, 'host "ip-da-vps"'],
      ['registra host vazio quando a request não traz nenhum', undefined, 'host ""'],
    ])('%s', (_name, headers, expected) => {
      const warn = jest.spyOn(Logger.prototype, 'warn').mockImplementation();
      const { host, status } = harness({ originalUrl: '/api/v1/settings', url: '/api/v1/settings', headers });

      new AllExceptionsFilter().catch(new TenantContextMissingError('findOne'), host);

      expect(status).toHaveBeenCalledWith(404);
      expect(warn).toHaveBeenCalledWith(expect.stringContaining(expected));
    });

    it('continua 500 se a loja estava no contexto (falha real de código)', () => {
      const { host, status } = harness({ originalUrl: '/api/v1/settings', url: '/api/v1/settings' });

      runWithTenant(tenantStoreFixture(), () =>
        new AllExceptionsFilter().catch(new TenantContextMissingError('find'), host),
      );

      expect(status).toHaveBeenCalledWith(500);
      expect(Logger.prototype.error).toHaveBeenCalled();
    });
  });
});
