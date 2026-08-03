import { NotFoundException } from '@nestjs/common';
import * as bcrypt from 'bcryptjs';
import type { UsersService } from '../users/users.service';
import type { PlanReconciliationService } from './plan-reconciliation.service';
import type { TenantPurgeService } from './tenant-purge.service';
import { TenantsController } from './tenant-platform.controller';
import type { TenantsService } from './tenants.service';

function tenant(id = 'tenant-1') {
  return { id, name: 'Flora', toJSON: jest.fn().mockReturnValue({ id, name: 'Flora' }) };
}

function setup() {
  const tenants = {
    listAllPaginated: jest.fn(),
    platformSummary: jest.fn(),
    countsByTenant: jest.fn(),
    update: jest.fn(),
    findById: jest.fn(),
  };
  const users = { findAllByTenant: jest.fn(), resetPassword: jest.fn() };
  const purge = { purge: jest.fn() };
  const reconciliation = { reconcileToPlan: jest.fn() };
  return {
    controller: new TenantsController(
      tenants as unknown as TenantsService,
      users as unknown as UsersService,
      purge as unknown as TenantPurgeService,
      reconciliation as unknown as PlanReconciliationService,
    ),
    tenants,
    users,
    purge,
    reconciliation,
  };
}

describe('Tenant platform controller', () => {
  beforeEach(() => {
    jest.useFakeTimers().setSystemTime(new Date('2026-08-03T12:00:00.000Z'));
  });

  afterEach(() => jest.useRealTimers());

  it('lists the first page with aggregate and zero fallback counters', async () => {
    const { controller, tenants } = setup();
    const first = tenant('tenant-1');
    const second = tenant('tenant-2');
    tenants.listAllPaginated.mockResolvedValue({ items: [first, second], total: 21 });
    tenants.platformSummary.mockResolvedValue({ active: 2 });
    tenants.countsByTenant.mockResolvedValue(new Map([['tenant-1', { products: 3 }]]));

    await expect(controller.listAll({})).resolves.toEqual({
      tenants: [
        { ...first, stats: { products: 3 } },
        { ...second, stats: { products: 0, orders: 0, admins: 0, ordersThisMonth: 0 } },
      ],
      total: 21,
      page: 1,
      limit: 20,
      pages: 2,
      summary: { active: 2 },
    });
    expect(tenants.listAllPaginated).toHaveBeenCalledWith(1, 20);
    expect(tenants.countsByTenant).toHaveBeenCalledWith(['tenant-1', 'tenant-2']);
  });

  it('honours explicit pagination', async () => {
    const { controller, tenants } = setup();
    tenants.listAllPaginated.mockResolvedValue({ items: [], total: 0 });
    tenants.platformSummary.mockResolvedValue({ active: 0 });
    tenants.countsByTenant.mockResolvedValue(new Map());

    await expect(controller.listAll({ page: 3, limit: 5 })).resolves.toMatchObject({
      page: 3,
      limit: 5,
      pages: 0,
    });
    expect(tenants.listAllPaginated).toHaveBeenCalledWith(3, 5);
  });

  it('updates ordinary fields without reconciling an unchanged plan', async () => {
    const { controller, tenants, reconciliation } = setup();
    const updated = tenant();
    tenants.update.mockResolvedValue(updated);

    await expect(controller.updateTenant('tenant-1', { name: 'Nova Flora' })).resolves.toEqual({
      id: 'tenant-1', name: 'Flora',
    });
    expect(tenants.update).toHaveBeenCalledWith('tenant-1', { name: 'Nova Flora' });
    expect(reconciliation.reconcileToPlan).not.toHaveBeenCalled();
  });

  it('clears all domain verification state', async () => {
    const { controller, tenants } = setup();
    tenants.update.mockResolvedValue(tenant());

    await controller.updateTenant('tenant-1', { customDomain: '' });

    expect(tenants.update).toHaveBeenCalledWith('tenant-1', {
      customDomain: null,
      customDomainStatus: 'pending',
      customDomainToken: null,
      customDomainVerifiedAt: null,
    });
  });

  it('marks a support-provided domain verified and reconciles plan changes', async () => {
    const { controller, tenants, reconciliation } = setup();
    const updated = tenant();
    tenants.update.mockResolvedValue(updated);

    await controller.updateTenant('tenant-1', {
      status: 'active', plan: 'pro', customDomain: 'flores.example',
    });

    expect(tenants.update).toHaveBeenCalledWith('tenant-1', {
      status: 'active',
      plan: 'pro',
      customDomain: 'flores.example',
      customDomainStatus: 'verified',
      customDomainVerifiedAt: new Date('2026-08-03T12:00:00.000Z'),
    });
    expect(reconciliation.reconcileToPlan).toHaveBeenCalledWith(updated, 'pro');
  });

  it('delegates destructive purge with an explicit confirmation', async () => {
    const { controller, purge } = setup();
    purge.purge.mockResolvedValue({ ok: true });

    await expect(controller.purgeTenant('tenant-1', 'flora')).resolves.toEqual({ ok: true });
    expect(purge.purge).toHaveBeenCalledWith('tenant-1', 'flora');
  });

  it('fails purge closed when confirmation is absent', async () => {
    const { controller, purge } = setup();
    purge.purge.mockResolvedValue({ ok: false });

    await controller.purgeTenant('tenant-1', undefined as unknown as string);
    expect(purge.purge).toHaveBeenCalledWith('tenant-1', '');
  });

  it('rejects listing users for an unknown tenant', async () => {
    const { controller, tenants, users } = setup();
    tenants.findById.mockResolvedValue(null);

    await expect(controller.listTenantUsers('missing')).rejects.toThrow(
      new NotFoundException('Loja não encontrada.'),
    );
    expect(users.findAllByTenant).not.toHaveBeenCalled();
  });

  it('serializes tenant users', async () => {
    const { controller, tenants, users } = setup();
    tenants.findById.mockResolvedValue(tenant());
    users.findAllByTenant.mockResolvedValue([
      { toJSON: jest.fn().mockReturnValue({ id: 'user-1', email: 'admin@example.com' }) },
    ]);

    await expect(controller.listTenantUsers('tenant-1')).resolves.toEqual({
      users: [{ id: 'user-1', email: 'admin@example.com' }],
    });
    expect(users.findAllByTenant).toHaveBeenCalledWith('tenant-1');
  });

  it('hashes and resets a tenant user password', async () => {
    jest.useRealTimers();
    const { controller, users } = setup();
    users.resetPassword.mockResolvedValue(true);

    await expect(
      controller.resetTenantUserPassword('tenant-1', 'user-1', { password: 'Strong123!' }),
    ).resolves.toEqual({ ok: true });
    const hash = users.resetPassword.mock.calls[0][2] as string;
    await expect(bcrypt.compare('Strong123!', hash)).resolves.toBe(true);
  });

  it('reports a user outside the tenant as absent', async () => {
    jest.useRealTimers();
    const { controller, users } = setup();
    users.resetPassword.mockResolvedValue(false);

    await expect(
      controller.resetTenantUserPassword('tenant-1', 'missing', { password: 'Strong123!' }),
    ).rejects.toThrow(new NotFoundException('Usuário não encontrado nesta loja.'));
  });
});
