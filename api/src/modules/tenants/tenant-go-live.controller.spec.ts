import { ForbiddenException, NotFoundException } from '@nestjs/common';
import type { AuthenticatedUser } from 'src/common/roles';
import { runWithTenant } from 'src/common/tenant-context';
import type { AuditService } from '../audit/audit.service';
import type { GoLiveService } from './go-live.service';
import { TenantsController } from './tenant-go-live.controller';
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
    plan: 'pro',
    isLive: false,
    goLiveAt: null,
    ...overrides,
  };
}

function setup() {
  const tenants = {
    findById: jest.fn().mockResolvedValue(tenant()),
    update: jest.fn(),
  };
  const goLive = {
    status: jest.fn().mockResolvedValue({ ready: true, live: false, items: [] }),
  };
  const audit = { record: jest.fn().mockResolvedValue(undefined) };
  return {
    controller: new TenantsController(
      tenants as unknown as TenantsService,
      goLive as unknown as GoLiveService,
      audit as unknown as AuditService,
    ),
    tenants,
    goLive,
    audit,
  };
}

function inTenant<T>(callback: () => T): T {
  return runWithTenant(
    tenantStoreFixture({ tenantId: 'tenant-1', slug: 'flora', name: 'Flora', plan: 'pro' }),
    callback,
  );
}

describe('Tenant go-live controller', () => {
  beforeEach(() => {
    jest.useFakeTimers().setSystemTime(new Date('2026-08-03T12:00:00.000Z'));
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('fails closed without tenant context', async () => {
    const { controller } = setup();

    await expect(controller.goLiveStatus()).rejects.toThrow(
      new NotFoundException('Loja não encontrada.'),
    );
  });

  it('delegates the recomputed preflight status', async () => {
    const { controller, tenants, goLive } = setup();
    const current = tenant();
    tenants.findById.mockResolvedValue(current);

    await expect(inTenant(() => controller.goLiveStatus())).resolves.toEqual({
      ready: true,
      live: false,
      items: [],
    });
    expect(goLive.status).toHaveBeenCalledWith(current);
  });

  it('keeps publish idempotent when the storefront is already live', async () => {
    const { controller, tenants, goLive, audit } = setup();
    tenants.findById.mockResolvedValue(
      tenant({ isLive: true, goLiveAt: new Date('2026-08-01T00:00:00.000Z') }),
    );

    await inTenant(() => controller.publish(user, '203.0.113.1'));

    expect(tenants.update).not.toHaveBeenCalled();
    expect(audit.record).not.toHaveBeenCalled();
    expect(goLive.status).toHaveBeenCalledTimes(1);
  });

  it('rejects publication while a mandatory preflight item is missing', async () => {
    const { controller, tenants, goLive, audit } = setup();
    goLive.status.mockResolvedValue({ ready: false, items: [{ key: 'payment', done: false }] });

    await expect(
      inTenant(() => controller.publish(user, '203.0.113.1')),
    ).rejects.toThrow(
      new ForbiddenException(
        'A loja ainda não cumpriu os itens obrigatórios para publicar.',
      ),
    );
    expect(tenants.update).not.toHaveBeenCalled();
    expect(audit.record).not.toHaveBeenCalled();
  });

  it('publishes, audits, then recomputes status from the updated tenant', async () => {
    const { controller, tenants, goLive, audit } = setup();
    const updated = tenant({
      isLive: true,
      goLiveAt: new Date('2026-08-03T12:00:00.000Z'),
    });
    tenants.update.mockResolvedValue(updated);
    goLive.status
      .mockResolvedValueOnce({ ready: true, live: false, items: [] })
      .mockResolvedValueOnce({ ready: true, live: true, items: [] });

    await expect(
      inTenant(() => controller.publish(user, '203.0.113.2')),
    ).resolves.toMatchObject({ live: true });

    expect(tenants.update).toHaveBeenCalledWith('tenant-1', {
      goLiveAt: new Date('2026-08-03T12:00:00.000Z'),
    });
    expect(audit.record).toHaveBeenCalledWith({
      action: 'tenant.published',
      actor: user,
      ip: '203.0.113.2',
      entity: 'tenant',
      entityId: 'tenant-1',
      summary: 'Loja "Flora" publicada (vitrine no ar).',
    });
    expect(tenants.update.mock.invocationCallOrder[0]).toBeLessThan(
      audit.record.mock.invocationCallOrder[0],
    );
    expect(audit.record.mock.invocationCallOrder[0]).toBeLessThan(
      goLive.status.mock.invocationCallOrder[1],
    );
    expect(goLive.status).toHaveBeenLastCalledWith(updated);
  });

  it('keeps unpublish idempotent while the store is already a draft', async () => {
    const { controller, tenants, goLive, audit } = setup();

    await inTenant(() => controller.unpublish(user, '203.0.113.3'));

    expect(tenants.update).not.toHaveBeenCalled();
    expect(audit.record).not.toHaveBeenCalled();
    expect(goLive.status).toHaveBeenCalledTimes(1);
  });

  it('unpublishes, audits and returns the recomputed draft status', async () => {
    const { controller, tenants, goLive, audit } = setup();
    tenants.findById.mockResolvedValue(
      tenant({ isLive: true, goLiveAt: new Date('2026-08-01T00:00:00.000Z') }),
    );
    const updated = tenant();
    tenants.update.mockResolvedValue(updated);
    goLive.status.mockResolvedValue({ ready: true, live: false, items: [] });

    await expect(
      inTenant(() => controller.unpublish(user, '203.0.113.4')),
    ).resolves.toMatchObject({ live: false });

    expect(tenants.update).toHaveBeenCalledWith('tenant-1', { goLiveAt: null });
    expect(audit.record).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'tenant.unpublished',
        summary: 'Loja "Flora" despublicada (voltou a rascunho).',
      }),
    );
    expect(goLive.status).toHaveBeenLastCalledWith(updated);
  });
});
