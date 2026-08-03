import { ForbiddenException } from '@nestjs/common';
import type { NextFunction, Request, Response } from 'express';
import { currentTenant } from 'src/common/tenant-context';
import type { TenantsService } from './tenants.service';
import { TenantResolverMiddleware } from './tenant-resolver.middleware';

const TENANT = {
  id: '507f1f77bcf86cd799439011',
  slug: 'flora', name: 'Flora & Lis', plan: 'pro', effectivePlan: 'pro',
  status: 'active',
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
      });
    });

    await middleware.use(req, {} as Response, next);
    expect(tenants.resolveByHost).toHaveBeenCalledWith('flora.example.com');
    expect(req.tenantSlug).toBe('flora');
    expect(req.tenantPlan).toBe('pro');
    expect(currentTenant()).toBeUndefined();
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
