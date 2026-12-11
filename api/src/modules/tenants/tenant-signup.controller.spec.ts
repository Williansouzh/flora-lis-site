import type { ConfigService } from '@nestjs/config';
import * as bcrypt from 'bcryptjs';
import { currentTenant } from 'src/common/tenant-context';
import type { AuthService } from '../auth/auth.service';
import type { MailService } from '../mail/mail.service';
import type { UsersService } from '../users/users.service';
import { TRIAL_DAYS, type TenantDocument } from './schemas/tenant.schema';
import { TenantsController } from './tenant-signup.controller';
import type { TenantsService } from './tenants.service';

function tenant(overrides: Record<string, unknown> = {}) {
  return {
    id: 'tenant-1',
    name: 'Flora',
    slug: 'flora',
    customDomain: null,
    customDomainStatus: 'pending',
    status: 'active',
    plan: 'free',
    effectivePlan: 'pro',
    inTrial: true,
    trialEndsAt: new Date('2026-08-17T12:00:00.000Z'),
    pastDueSince: null,
    onboardingCompleted: false,
    goLiveAt: null,
    isLive: false,
    profile: undefined,
    ...overrides,
  } as unknown as TenantDocument;
}

const dto = {
  storeName: 'Flora',
  slug: 'flora',
  adminName: 'Maria',
  email: '  MARIA@EXAMPLE.COM ',
  password: 'StrongPassword123!',
  referralCode: 'FLORA-1234',
} as const;

function setup() {
  const created = tenant();
  const tenants = {
    create: jest.fn().mockResolvedValue(created),
    remove: jest.fn().mockResolvedValue(undefined),
    startTrial: jest.fn().mockResolvedValue(undefined),
    update: jest.fn().mockResolvedValue(created),
    findById: jest.fn().mockResolvedValue(created),
  };
  const users = { create: jest.fn().mockResolvedValue({ id: 'user-1' }) };
  const auth = { createSignupLoginGrant: jest.fn().mockResolvedValue('grant-code') };
  const mail = { sendWelcome: jest.fn().mockResolvedValue(undefined) };
  const config = { get: jest.fn().mockReturnValue('shops.example') };
  return {
    controller: new TenantsController(
      tenants as unknown as TenantsService,
      users as unknown as UsersService,
      mail as unknown as MailService,
      config as unknown as ConfigService,
      auth as unknown as AuthService,
    ),
    tenants,
    users,
    mail,
    config,
    auth,
    created,
  };
}

describe('Tenant signup controller', () => {
  it('creates the tenant admin inside its context and starts the trial', async () => {
    const { controller, tenants, users, mail, auth } = setup();
    let observedContext: ReturnType<typeof currentTenant>;
    users.create.mockImplementation(async () => {
      observedContext = currentTenant();
      return { id: 'user-1' };
    });

    const result = await controller.signup({ ...dto });

    expect(tenants.create).toHaveBeenCalledWith({
      name: 'Flora', slug: 'flora', referralCode: 'FLORA-1234',
    });
    expect(observedContext!).toMatchObject({ tenantId: 'tenant-1', slug: 'flora' });
    const admin = users.create.mock.calls[0][0];
    expect(admin).toMatchObject({ name: 'Maria', email: 'maria@example.com', role: 'master' });
    await expect(bcrypt.compare(dto.password, admin.passwordHash)).resolves.toBe(true);
    expect(tenants.startTrial).toHaveBeenCalledWith('tenant-1', TRIAL_DAYS);
    expect(mail.sendWelcome).toHaveBeenCalledWith('maria@example.com', {
      name: 'Maria',
      storeName: 'Flora',
      setupUrl: 'https://flora.shops.example/admin/comecar',
    });
    expect(result.tenant).toMatchObject({ id: 'tenant-1', effectivePlan: 'pro', live: false });
    expect(result.loginCode).toBe('grant-code');
    expect(auth.createSignupLoginGrant).toHaveBeenCalledWith('tenant-1', { id: 'user-1' });
  });

  it('usa o _id do admin quando o documento não traz o getter id', async () => {
    const { controller, users, auth } = setup();
    users.create.mockResolvedValue({ _id: { toString: () => 'oid-9' }, sessionVersion: 4 });

    await controller.signup({ ...dto });

    expect(auth.createSignupLoginGrant).toHaveBeenCalledWith('tenant-1', {
      id: 'oid-9',
      sessionVersion: 4,
    });
  });

  it('não derruba o cadastro se o grant do login automático falhar', async () => {
    const { controller, auth, tenants } = setup();
    auth.createSignupLoginGrant.mockRejectedValue(new Error('mongo fora'));

    const result = await controller.signup({ ...dto });

    expect(result.loginCode).toBeNull();
    expect(result.tenant).toMatchObject({ id: 'tenant-1' });
    expect(tenants.remove).not.toHaveBeenCalled();
  });

  it('seeds the selected personality and serializes a live profile', async () => {
    const { controller, tenants } = setup();
    tenants.findById.mockResolvedValue(tenant({
      goLiveAt: new Date('2026-08-03T12:00:00.000Z'),
      isLive: true,
      profile: { personality: 'romantica', occasions: ['casamento'], goal: 'vender', region: 'CE' },
    }));

    const result = await controller.signup({ ...dto, personality: 'romantica' });

    expect(tenants.update).toHaveBeenCalledWith('tenant-1', {
      profile: { personality: 'romantica', occasions: [], goal: null, region: '' },
    });
    expect(result.tenant).toMatchObject({
      goLiveAt: '2026-08-03T12:00:00.000Z',
      live: true,
      profile: { personality: 'romantica', occasions: ['casamento'], goal: 'vender', region: 'CE' },
    });
  });

  it('uses the public domain default and the created tenant when reload misses', async () => {
    const { controller, tenants, config, mail } = setup();
    config.get.mockReturnValue(undefined);
    tenants.findById.mockResolvedValue(null);

    const result = await controller.signup({ ...dto, referralCode: undefined });

    expect(mail.sendWelcome).toHaveBeenCalledWith(
      'maria@example.com',
      expect.objectContaining({ setupUrl: 'https://flora.floruna.com.br/admin/comecar' }),
    );
    expect(tenants.update).not.toHaveBeenCalled();
    expect(result.tenant.profile).toEqual({
      personality: null, occasions: [], goal: null, region: '',
    });
  });

  it('removes the orphan tenant and preserves the admin creation error', async () => {
    const { controller, tenants, users, mail } = setup();
    const error = new Error('duplicate admin');
    users.create.mockRejectedValue(error);

    await expect(controller.signup({ ...dto })).rejects.toBe(error);
    expect(tenants.remove).toHaveBeenCalledWith('tenant-1');
    expect(tenants.startTrial).not.toHaveBeenCalled();
    expect(mail.sendWelcome).not.toHaveBeenCalled();
  });
});
