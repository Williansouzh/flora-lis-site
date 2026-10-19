import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { runWithTenant } from 'src/common/tenant-context';
import type { AuditService } from '../audit/audit.service';
import type { AuthenticatedUser } from 'src/common/roles';
import type { CustomDomainService } from './custom-domain.service';
import { TenantsController } from './tenant-domains.controller';
import type { TenantsService } from './tenants.service';
import { tenantStoreFixture } from 'src/common/tenant-context.fixture';

const user = {
  sub: 'user-1',
  role: 'master',
  tenantId: 'tenant-1',
} as AuthenticatedUser;

function tenant(overrides: Record<string, unknown> = {}) {
  return {
    id: 'tenant-1',
    slug: 'flora',
    name: 'Flora',
    effectivePlan: 'pro',
    customDomain: null,
    customDomainStatus: 'pending',
    ...overrides,
  };
}

function setup() {
  const tenants = {
    findById: jest.fn().mockResolvedValue(tenant()),
    limitsFor: jest.fn().mockReturnValue({ allowCustomDomain: true }),
    isServedHost: jest.fn().mockResolvedValue(true),
    listVerifiedCustomDomainsPaginated: jest.fn().mockResolvedValue({
      items: [],
      total: 0,
    }),
  };
  const domains = {
    instructionsFor: jest.fn(),
    request: jest.fn(),
    verify: jest.fn(),
    remove: jest.fn().mockResolvedValue(undefined),
  };
  const audit = { record: jest.fn().mockResolvedValue(undefined) };
  const controller = new TenantsController(
    tenants as unknown as TenantsService,
    domains as unknown as CustomDomainService,
    audit as unknown as AuditService,
  );
  return { controller, tenants, domains, audit };
}

function inTenant<T>(callback: () => T): T {
  return runWithTenant(
    tenantStoreFixture({ tenantId: 'tenant-1', slug: 'flora', name: 'Flora', plan: 'pro' }),
    callback,
  );
}

describe('Tenant domains controller', () => {
  it('fails closed without a resolved tenant', async () => {
    const { controller } = setup();

    await expect(controller.domainStatus()).rejects.toThrow(
      new NotFoundException('Loja não encontrada.'),
    );
  });

  it('returns an empty state without querying DNS instructions', async () => {
    const { controller, domains } = setup();

    await expect(inTenant(() => controller.domainStatus())).resolves.toEqual({
      domain: null,
    });
    expect(domains.instructionsFor).not.toHaveBeenCalled();
  });

  it('returns DNS instructions for the current tenant', async () => {
    const { controller, tenants, domains } = setup();
    const current = tenant({ customDomain: 'flora.example.org' });
    tenants.findById.mockResolvedValue(current);
    domains.instructionsFor.mockReturnValue({
      domain: 'flora.example.org',
      txt: 'verification-token',
    });

    await expect(inTenant(() => controller.domainStatus())).resolves.toEqual({
      domain: 'flora.example.org',
      txt: 'verification-token',
    });
    expect(domains.instructionsFor).toHaveBeenCalledWith(current);
  });

  it('rejects request and verification when the effective plan disallows domains', async () => {
    const { controller, tenants, domains, audit } = setup();
    tenants.limitsFor.mockReturnValue({ allowCustomDomain: false });

    await expect(
      inTenant(() =>
        controller.requestDomain(
          { domain: 'flora.example.org' },
          user,
          '203.0.113.1',
        ),
      ),
    ).rejects.toThrow(
      new ForbiddenException(
        'Domínio próprio é exclusivo do plano Profissional.',
      ),
    );
    await expect(
      inTenant(() => controller.verifyDomain(user, '203.0.113.1')),
    ).rejects.toThrow(ForbiddenException);
    expect(domains.request).not.toHaveBeenCalled();
    expect(domains.verify).not.toHaveBeenCalled();
    expect(audit.record).not.toHaveBeenCalled();
  });

  it('requests a domain and audits only after the service accepts it', async () => {
    const { controller, tenants, domains, audit } = setup();
    const current = tenant();
    tenants.findById.mockResolvedValue(current);
    domains.request.mockResolvedValue({ domain: 'flora.example.org' });

    await expect(
      inTenant(() =>
        controller.requestDomain(
          { domain: 'flora.example.org' },
          user,
          '203.0.113.1',
        ),
      ),
    ).resolves.toEqual({ domain: 'flora.example.org' });
    expect(domains.request).toHaveBeenCalledWith(current, 'flora.example.org');
    expect(audit.record).toHaveBeenCalledWith({
      action: 'domain.changed',
      actor: user,
      ip: '203.0.113.1',
      entity: 'tenant',
      entityId: 'tenant-1',
      summary: 'Domínio próprio solicitado: flora.example.org',
      changedFields: ['customDomain'],
    });
    expect(domains.request.mock.invocationCallOrder[0]).toBeLessThan(
      audit.record.mock.invocationCallOrder[0],
    );
  });

  it('verifies ownership and records the status transition', async () => {
    const { controller, domains, audit } = setup();
    domains.verify.mockResolvedValue({ domain: 'flora.example.org' });

    await expect(
      inTenant(() => controller.verifyDomain(user, '203.0.113.2')),
    ).resolves.toEqual({ domain: 'flora.example.org' });
    expect(audit.record).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'domain.changed',
        summary: 'Domínio próprio verificado: flora.example.org',
        changedFields: ['customDomainStatus'],
      }),
    );
  });

  it('removes the domain before recording the audit event', async () => {
    const { controller, domains, audit } = setup();

    await expect(
      inTenant(() => controller.removeDomain(user, '203.0.113.3')),
    ).resolves.toBeUndefined();
    expect(domains.remove).toHaveBeenCalledWith(expect.objectContaining({ id: 'tenant-1' }));
    expect(audit.record).toHaveBeenCalledWith(
      expect.objectContaining({
        summary: 'Domínio próprio removido',
        changedFields: ['customDomain'],
      }),
    );
    expect(domains.remove.mock.invocationCallOrder[0]).toBeLessThan(
      audit.record.mock.invocationCallOrder[0],
    );
  });

  it.each([
    [{}, 1, 100],
    [{ page: 2, limit: 25 }, 2, 25],
  ])('paginates verified domains with query %o', async (query, page, limit) => {
    const { controller, tenants } = setup();
    tenants.listVerifiedCustomDomainsPaginated.mockResolvedValue({
      items: [
        {
          customDomain: 'flora.example.org',
          slug: 'flora',
          customDomainVerifiedAt: new Date('2026-08-01T00:00:00.000Z'),
        },
      ],
      total: 51,
    });

    await expect(controller.listCustomDomains(query)).resolves.toEqual({
      domains: [
        {
          domain: 'flora.example.org',
          slug: 'flora',
          verifiedAt: new Date('2026-08-01T00:00:00.000Z'),
        },
      ],
      total: 51,
      page,
      limit,
      pages: Math.ceil(51 / limit),
    });
    expect(tenants.listVerifiedCustomDomainsPaginated).toHaveBeenCalledWith(
      page,
      limit,
    );
  });

  it('answers the TLS ask with 200 for served hosts and 404 otherwise', async () => {
    const { controller, tenants } = setup();

    await expect(controller.tlsAllowed('flora.shops.example')).resolves.toEqual({ allowed: true });
    expect(tenants.isServedHost).toHaveBeenCalledWith('flora.shops.example');

    tenants.isServedHost.mockResolvedValueOnce(false);
    await expect(controller.tlsAllowed('evil.example')).rejects.toBeInstanceOf(NotFoundException);

    await controller.tlsAllowed(undefined);
    expect(tenants.isServedHost).toHaveBeenLastCalledWith('');
  });
});
