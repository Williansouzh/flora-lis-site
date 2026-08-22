import { ForbiddenException } from '@nestjs/common';
import type { NextFunction, Request, Response } from 'express';
import { currentTenant } from 'src/common/tenant-context';
import type { TenantsService } from './tenants.service';
import { TenantResolverMiddleware } from './tenant-resolver.middleware';

const TENANT = {
  id: '507f1f77bcf86cd799439011',
  slug: 'flora', name: 'Flora & Lis', plan: 'pro', effectivePlan: 'pro',
  status: 'active',
  region: 'BR', currency: 'BRL', timeZone: 'America/Sao_Paulo',
  defaultLocale: 'pt-BR',
};

function request(overrides: Record<string, unknown> = {}) {
  return {
    headers: { host: 'flora.example.com' },
    originalUrl: '/api/products',
    url: '/api/products',
    path: '/api/products',
    ...overrides,
  } as unknown as Request & {
    tenantSlug?: string;
    tenantPlan?: string;
  };
}

function build(tenant: typeof TENANT | null = TENANT) {
  const tenants = {
    resolveByHost: jest.fn().mockResolvedValue(tenant),
  } as unknown as TenantsService;
  const middleware = new TenantResolverMiddleware(tenants);
  return { middleware, tenants };
}

describe('TenantResolverMiddleware', () => {
  it.each([
    '/api/health',
    '/api/v1/health/live',
    '/health/ready?probe=1',
  ])('não consulta banco para health: %s', async (originalUrl) => {
    const { middleware, tenants } = build();
    const next = jest.fn();

    await middleware.use(
      request({ originalUrl }), {} as Response, next,
    );
    expect(next).toHaveBeenCalledTimes(1);
    expect(tenants.resolveByHost).not.toHaveBeenCalled();
  });

  it('prioriza x-tenant-host, anexa metadados e abre o contexto', async () => {
    const { middleware, tenants } = build();
    const req = request({
      headers: {
        host: 'api.internal',
        'x-tenant-host': 'flora.example.com',
      },
    });
    const next: NextFunction = jest.fn(() => {
      expect(currentTenant()).toEqual({
        tenantId: TENANT.id, slug: 'flora', name: 'Flora & Lis', plan: 'pro',
        region: 'BR', currency: 'BRL', timeZone: 'America/Sao_Paulo',
        defaultLocale: 'pt-BR',
      });
    });

    await middleware.use(req, {} as Response, next);
    expect(tenants.resolveByHost).toHaveBeenCalledWith('flora.example.com');
    expect(req.tenantSlug).toBe('flora');
    expect(req.tenantPlan).toBe('pro');
    expect(currentTenant()).toBeUndefined();
  });

  /*
   * O eixo de MERCADO sai do documento da loja, não de constante no código.
   * Sem isto, moeda e fuso voltariam a ser globais e uma loja fora do Brasil
   * fecharia o dia no fuso errado — o bug que a separação de eixos evita.
   */
  it('propaga a região, a moeda e o fuso DA LOJA para o contexto', async () => {
    const { middleware } = build({
      ...TENANT,
      slug: 'lisboa',
      region: 'PT',
      currency: 'EUR',
      timeZone: 'Europe/Lisbon',
      defaultLocale: 'pt-BR',
    });
    const next: NextFunction = jest.fn(() => {
      expect(currentTenant()).toMatchObject({
        region: 'PT', currency: 'EUR', timeZone: 'Europe/Lisbon',
      });
    });

    await middleware.use(request(), {} as Response, next);
    expect(next).toHaveBeenCalledTimes(1);
  });

  /*
   * Documento anterior à migração 0035 (ou vindo de um backup antigo): o
   * contexto assume os valores que o código já cravava, para que a janela
   * entre deploy e migração não mude o comportamento de nenhuma loja.
   */
  it('usa os valores históricos quando o documento ainda não tem os campos', async () => {
    const { middleware } = build({
      id: TENANT.id, slug: 'antiga', name: 'Loja Antiga',
      plan: 'free', effectivePlan: 'free', status: 'active',
    } as unknown as typeof TENANT);
    const next: NextFunction = jest.fn(() => {
      expect(currentTenant()).toMatchObject({
        region: 'BR', currency: 'BRL', timeZone: 'America/Sao_Paulo',
        defaultLocale: 'pt-BR',
      });
    });

    await middleware.use(request(), {} as Response, next);
    expect(next).toHaveBeenCalledTimes(1);
  });

  it('usa Host quando o cabeçalho interno não existe', async () => {
    const { middleware, tenants } = build();
    await middleware.use(request(), {} as Response, jest.fn());
    expect(tenants.resolveByHost).toHaveBeenCalledWith('flora.example.com');
  });

  it('continua sem contexto quando o host não corresponde a uma loja', async () => {
    const { middleware } = build(null);
    const next = jest.fn(() => expect(currentTenant()).toBeUndefined());
    await middleware.use(request(), {} as Response, next);
    expect(next).toHaveBeenCalledTimes(1);
  });

  it('bloqueia loja suspensa nas rotas de negócio', async () => {
    const { middleware } = build({ ...TENANT, status: 'suspended' });
    const next = jest.fn();
    await expect(middleware.use(
      request({ originalUrl: '/api/orders' }), {} as Response, next,
    )).rejects.toBeInstanceOf(ForbiddenException);
    expect(next).not.toHaveBeenCalled();
  });

  it.each([
    '/api/auth/admin/login',
    '/api/auth/admin/verify-otp',
    '/api/auth/admin/impersonate/507f1f77bcf86cd799439012',
    '/api/tenants',
    '/api/tenants/507f1f77bcf86cd799439012/billing',
    '/api/showcase/items',
  ])('permite plano de controle para loja suspensa: %s', async (originalUrl) => {
    const { middleware } = build({ ...TENANT, status: 'suspended' });
    const next = jest.fn(() => expect(currentTenant()?.slug).toBe('flora'));
    await middleware.use(request({ originalUrl }), {} as Response, next);
    expect(next).toHaveBeenCalledTimes(1);
  });

  it('resolve caminho por url quando originalUrl está vazio e remove query', async () => {
    const { middleware } = build({ ...TENANT, status: 'suspended' });
    const next = jest.fn();
    await middleware.use(request({
      originalUrl: '', url: '/api/auth/admin/login?return=/painel',
    }), {} as Response, next);
    expect(next).toHaveBeenCalledTimes(1);
  });
});
