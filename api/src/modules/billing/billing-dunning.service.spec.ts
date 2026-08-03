import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { CronLockService } from 'src/common/scheduling/cron-lock.service';
import { currentTenantId } from 'src/common/tenant-context';
import type { MailService } from '../mail/mail.service';
import type { PlanReconciliationService } from '../tenants/plan-reconciliation.service';
import type { TenantDocument } from '../tenants/schemas/tenant.schema';
import type { TenantsService } from '../tenants/tenants.service';
import type { UsersService } from '../users/users.service';
import type { BillingEventService } from './billing-event.service';
import { BillingDunningService } from './billing-dunning.service';

const DAY = 24 * 60 * 60 * 1000;

function tenant(overrides: Record<string, unknown> = {}) {
  return {
    id: 'tenant-1',
    slug: 'flora',
    name: 'Flora',
    plan: 'pro',
    dunningNoticesSent: 0,
    ...overrides,
  } as unknown as TenantDocument;
}

function setup(configValues: Record<string, string | undefined> = {}) {
  const tenants = {
    listPastDue: jest.fn().mockResolvedValue([]),
    listOnTrial: jest.fn().mockResolvedValue([]),
    listNeedingOnboardingNudge: jest.fn().mockResolvedValue([]),
    setPlan: jest.fn().mockResolvedValue(undefined),
    recordDunningNotice: jest.fn().mockResolvedValue(undefined),
    markOnboardingNudged: jest.fn().mockResolvedValue(undefined),
  };
  const users = {
    findAllInTenant: jest.fn().mockResolvedValue([
      { role: 'master', email: 'owner@example.com', name: 'Owner' },
      { role: 'operator', email: 'operator@example.com', name: 'Operator' },
    ]),
  };
  const mail = {
    sendPaymentFailed: jest.fn().mockResolvedValue(undefined),
    sendPlanDowngraded: jest.fn().mockResolvedValue(undefined),
    sendTrialEnding: jest.fn().mockResolvedValue(undefined),
    sendOnboardingNudge: jest.fn().mockResolvedValue(undefined),
  };
  const reconciliation = { reconcileToFree: jest.fn().mockResolvedValue(undefined) };
  const events = { record: jest.fn().mockResolvedValue(undefined) };
  const locks = {
    run: jest.fn().mockImplementation(
      async (_name: string, _ttl: number, task: () => Promise<void>) => {
        await task();
        return true;
      },
    ),
  };
  const config = {
    get: (key: string) => configValues[key],
  } as ConfigService;
  const service = new BillingDunningService(
    tenants as unknown as TenantsService,
    users as unknown as UsersService,
    mail as unknown as MailService,
    reconciliation as unknown as PlanReconciliationService,
    events as unknown as BillingEventService,
    locks as unknown as CronLockService,
    config,
  );
  return { service, tenants, users, mail, reconciliation, events, locks };
}

describe('BillingDunningService', () => {
  const now = new Date('2026-08-02T12:00:00.000Z');

  beforeEach(() => {
    jest.useFakeTimers().setSystemTime(now);
    jest.spyOn(Logger.prototype, 'error').mockImplementation();
    jest.spyOn(Logger.prototype, 'warn').mockImplementation();
  });

  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it('serializa as três etapas da régua sob o mesmo lock', async () => {
    const { service, locks, tenants } = setup();

    await service.run();

    expect(locks.run).toHaveBeenCalledWith('billing:dunning', 15 * 60_000, expect.any(Function));
    expect(tenants.listPastDue.mock.invocationCallOrder[0]).toBeLessThan(
      tenants.listOnTrial.mock.invocationCallOrder[0],
    );
    expect(tenants.listOnTrial.mock.invocationCallOrder[0]).toBeLessThan(
      tenants.listNeedingOnboardingNudge.mock.invocationCallOrder[0],
    );
  });

  it.each([
    [0, 0, 1, 7],
    [3, 1, 2, 4],
    [6, 2, 3, 1],
  ])('envia e registra o marco do dia %i uma única vez', async (elapsed, sent, due, daysLeft) => {
    const { service, tenants, users, mail } = setup({ frontendUrl: 'https://admin.example.com' });
    tenants.listPastDue.mockResolvedValue([
      tenant({ pastDueSince: new Date(now.getTime() - elapsed * DAY), dunningNoticesSent: sent }),
    ]);
    users.findAllInTenant.mockImplementation(async () => {
      expect(currentTenantId()).toBe('tenant-1');
      return [{ role: 'master', email: 'owner@example.com', name: 'Owner' }];
    });

    await service.run();

    expect(mail.sendPaymentFailed).toHaveBeenCalledWith('owner@example.com', {
      name: 'Owner',
      storeName: 'Flora',
      daysLeft,
      billingUrl: 'https://admin.example.com/admin/plano',
    });
    expect(tenants.recordDunningNotice).toHaveBeenCalledWith('tenant-1', due);
  });

  it('não repete marco já registrado nem envia para papel não master', async () => {
    const { service, tenants, mail } = setup();
    tenants.listPastDue.mockResolvedValue([
      tenant({ pastDueSince: new Date(now.getTime() - 3 * DAY), dunningNoticesSent: 2 }),
    ]);

    await service.run();

    expect(mail.sendPaymentFailed).not.toHaveBeenCalled();
    expect(tenants.recordDunningNotice).not.toHaveBeenCalled();
  });

  it('rebaixa após a graça, reconcilia e registra o evento antes de notificar', async () => {
    const { service, tenants, mail, reconciliation, events } = setup();
    const overdue = tenant({
      customDomain: 'flora.example.org',
      pastDueSince: new Date(now.getTime() - 8 * DAY),
    });
    tenants.listPastDue.mockResolvedValue([overdue]);

    await service.run();

    expect(tenants.setPlan).toHaveBeenCalledWith('tenant-1', 'free', null);
    expect(reconciliation.reconcileToFree).toHaveBeenCalledWith(overdue);
    expect(events.record).toHaveBeenCalledWith(overdue, 'downgraded');
    expect(mail.sendPlanDowngraded).toHaveBeenCalledWith(
      'owner@example.com',
      expect.objectContaining({ billingUrl: 'https://flora.example.org/admin/plano' }),
    );
    expect(tenants.setPlan.mock.invocationCallOrder[0]).toBeLessThan(
      reconciliation.reconcileToFree.mock.invocationCallOrder[0],
    );
    expect(Logger.prototype.warn).toHaveBeenCalledWith(
      'Loja "flora" rebaixada para Grátis após 8 dias de inadimplência.',
    );
  });

  it('avisa somente nos marcos de três e um dia do trial', async () => {
    const { service, tenants, mail } = setup({ frontendUrl: 'https://admin.example.com' });
    tenants.listOnTrial.mockResolvedValue([
      tenant({ id: 'trial-3', trialEndsAt: new Date(now.getTime() + 3 * DAY) }),
      tenant({ id: 'trial-2', trialEndsAt: new Date(now.getTime() + 2 * DAY) }),
      tenant({ id: 'trial-1', trialEndsAt: new Date(now.getTime() + DAY) }),
    ]);

    await service.run();

    expect(mail.sendTrialEnding).toHaveBeenCalledTimes(2);
    expect(mail.sendTrialEnding).toHaveBeenNthCalledWith(
      1,
      'owner@example.com',
      expect.objectContaining({ daysLeft: 3 }),
    );
    expect(mail.sendTrialEnding).toHaveBeenNthCalledWith(
      2,
      'owner@example.com',
      expect.objectContaining({ daysLeft: 1 }),
    );
  });

  it('marca onboarding após tentar todos os masters e usa o domínio da loja', async () => {
    const { service, tenants, mail } = setup({ platformDomain: 'shops.example.com' });
    tenants.listNeedingOnboardingNudge.mockResolvedValue([
      tenant({ customDomain: undefined }),
      tenant({ id: 'tenant-2', slug: 'garden', customDomain: 'garden.example.org' }),
    ]);

    await service.run();

    expect(tenants.listNeedingOnboardingNudge).toHaveBeenCalledWith(2);
    expect(mail.sendOnboardingNudge).toHaveBeenNthCalledWith(
      1,
      'owner@example.com',
      expect.objectContaining({ setupUrl: 'https://flora.shops.example.com/admin/comecar' }),
    );
    expect(mail.sendOnboardingNudge).toHaveBeenNthCalledWith(
      2,
      'owner@example.com',
      expect.objectContaining({ setupUrl: 'https://garden.example.org/admin/comecar' }),
    );
    expect(tenants.markOnboardingNudged.mock.calls).toEqual([
      ['tenant-1'],
      ['tenant-2'],
    ]);
  });

  it.each([
    ['inadimplência', 'listPastDue'],
    ['trial', 'listOnTrial'],
    ['onboarding', 'listNeedingOnboardingNudge'],
  ])('isola falha na etapa de %s', async (_label, method) => {
    const { service, tenants, users } = setup();
    const failing = tenant({ slug: 'broken' });
    if (method === 'listPastDue') {
      tenants.listPastDue.mockResolvedValue([failing]);
      failing.pastDueSince = new Date(now.getTime() - DAY);
    } else if (method === 'listOnTrial') {
      tenants.listOnTrial.mockResolvedValue([failing]);
      failing.trialEndsAt = new Date(now.getTime() + DAY);
    } else {
      tenants.listNeedingOnboardingNudge.mockResolvedValue([failing]);
    }
    users.findAllInTenant.mockRejectedValue(new Error('users offline'));

    await expect(service.run()).resolves.toBeUndefined();

    expect(Logger.prototype.error).toHaveBeenCalledWith(
      expect.stringContaining('"broken"'),
      expect.any(Error),
    );
  });

  it('tolera falha individual de e-mail sem incluir operadores', async () => {
    const { service, tenants, mail } = setup();
    tenants.listOnTrial.mockResolvedValue([
      tenant({ trialEndsAt: new Date(now.getTime() + DAY) }),
    ]);
    mail.sendTrialEnding.mockRejectedValue(new Error('smtp offline'));

    await expect(service.run()).resolves.toBeUndefined();

    expect(mail.sendTrialEnding).toHaveBeenCalledTimes(1);
  });
});
