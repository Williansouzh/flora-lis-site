import { Logger } from '@nestjs/common';
import type { CronLockService } from 'src/common/scheduling/cron-lock.service';
import { currentTenantId } from 'src/common/tenant-context';
import type { MailService } from '../mail/mail.service';
import type { SettingsService } from '../settings/settings.service';
import type { TenantDocument } from '../tenants/schemas/tenant.schema';
import type { TenantsService } from '../tenants/tenants.service';
import type { StockLotRepository } from './stock-lot.repository';
import { StockAlertsService } from './stock-alerts.service';

function tenant(overrides: Record<string, unknown> = {}) {
  return {
    id: 'tenant-1',
    slug: 'flora',
    name: 'Flora',
    plan: 'pro',
    ...overrides,
  } as unknown as TenantDocument;
}

function lot(overrides: Record<string, unknown> = {}) {
  return {
    productName: 'Rosas',
    quantity: 7,
    expiresAt: new Date('2026-08-04T12:00:00.000Z'),
    ...overrides,
  };
}

function setup(executeLock = true) {
  const lotRepo = { listExpiring: jest.fn().mockResolvedValue([]) };
  const settings = { getAlertEmails: jest.fn().mockResolvedValue([]) };
  const tenants = { listActive: jest.fn().mockResolvedValue([]) };
  const mail = { sendStockAlert: jest.fn().mockResolvedValue(undefined) };
  const locks = {
    run: jest.fn().mockImplementation(
      async (_name: string, _ttl: number, task: () => Promise<void>) => {
        if (!executeLock) return false;
        await task();
        return true;
      },
    ),
  };
  const service = new StockAlertsService(
    lotRepo as unknown as StockLotRepository,
    settings as unknown as SettingsService,
    tenants as unknown as TenantsService,
    mail as unknown as MailService,
    locks as unknown as CronLockService,
  );
  return { service, lotRepo, settings, tenants, mail, locks };
}

describe('StockAlertsService', () => {
  const now = new Date('2026-08-02T12:00:00.000Z');

  beforeEach(() => {
    jest.useFakeTimers().setSystemTime(now);
    jest.spyOn(Logger.prototype, 'error').mockImplementation();
    jest.spyOn(Logger.prototype, 'warn').mockImplementation();
    jest.spyOn(Logger.prototype, 'log').mockImplementation();
  });

  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it('coordena o tick diário com lock distribuído', async () => {
    const { service, locks } = setup();

    await service.checkExpiringLots();

    expect(locks.run).toHaveBeenCalledWith(
      'stock:expiring-alerts',
      15 * 60_000,
      expect.any(Function),
    );
  });

  it('não consulta tenants quando outra réplica detém o lock', async () => {
    const { service, tenants } = setup(false);

    await service.checkExpiringLots();

    expect(tenants.listActive).not.toHaveBeenCalled();
  });

  it('consulta o horizonte de três dias dentro do tenant correto', async () => {
    const { service, tenants, lotRepo, settings } = setup();
    tenants.listActive.mockResolvedValue([tenant()]);
    lotRepo.listExpiring.mockImplementation(async (before: Date) => {
      expect(currentTenantId()).toBe('tenant-1');
      expect(before).toEqual(new Date('2026-08-05T12:00:00.000Z'));
      return [];
    });

    await service.checkExpiringLots();

    expect(settings.getAlertEmails).not.toHaveBeenCalled();
  });

  it('não envia quando não existe destinatário e emite aviso operacional', async () => {
    const { service, tenants, lotRepo, settings, mail } = setup();
    tenants.listActive.mockResolvedValue([tenant()]);
    lotRepo.listExpiring.mockResolvedValue([lot()]);
    settings.getAlertEmails.mockResolvedValue([]);

    await service.checkExpiringLots();

    expect(mail.sendStockAlert).not.toHaveBeenCalled();
    expect(Logger.prototype.warn).toHaveBeenCalledWith(
      'Loja "flora": lotes próximos do vencimento mas nenhum email de alerta configurado.',
    );
  });

  it('envia o mesmo snapshot mínimo a todos os destinatários', async () => {
    const { service, tenants, lotRepo, settings, mail } = setup();
    tenants.listActive.mockResolvedValue([tenant()]);
    lotRepo.listExpiring.mockResolvedValue([
      lot(),
      lot({
        productName: 'Lírios',
        quantity: 2,
        expiresAt: new Date('2026-08-05T08:00:00.000Z'),
        internalCost: 999_999,
      }),
    ]);
    settings.getAlertEmails.mockResolvedValue([
      'owner@example.com',
      'stock@example.com',
    ]);
    const expectedPayload = [
      {
        productName: 'Rosas',
        quantity: 7,
        expiresAt: new Date('2026-08-04T12:00:00.000Z'),
      },
      {
        productName: 'Lírios',
        quantity: 2,
        expiresAt: new Date('2026-08-05T08:00:00.000Z'),
      },
    ];

    await service.checkExpiringLots();

    expect(mail.sendStockAlert.mock.calls).toEqual([
      ['owner@example.com', expectedPayload],
      ['stock@example.com', expectedPayload],
    ]);
    expect(Logger.prototype.log).toHaveBeenCalledWith(
      'Loja "flora": alerta de estoque enviado para owner@example.com, stock@example.com (2 lotes).',
    );
  });

  it('isola falha de uma loja e continua na próxima', async () => {
    const { service, tenants, lotRepo, settings, mail } = setup();
    tenants.listActive.mockResolvedValue([
      tenant({ id: 'tenant-a', slug: 'tenant-a' }),
      tenant({ id: 'tenant-b', slug: 'tenant-b' }),
    ]);
    lotRepo.listExpiring
      .mockRejectedValueOnce(new Error('tenant-a offline'))
      .mockResolvedValueOnce([lot()]);
    settings.getAlertEmails.mockResolvedValue(['owner@example.com']);

    await service.checkExpiringLots();

    expect(lotRepo.listExpiring).toHaveBeenCalledTimes(2);
    expect(mail.sendStockAlert).toHaveBeenCalledTimes(1);
    expect(Logger.prototype.error).toHaveBeenCalledWith(
      'Alerta de estoque falhou para a loja "tenant-a"',
      expect.any(Error),
    );
  });

  it('não anuncia sucesso quando o provedor de e-mail falha', async () => {
    const { service, tenants, lotRepo, settings, mail } = setup();
    tenants.listActive.mockResolvedValue([tenant()]);
    lotRepo.listExpiring.mockResolvedValue([lot()]);
    settings.getAlertEmails.mockResolvedValue(['owner@example.com']);
    mail.sendStockAlert.mockRejectedValue(new Error('smtp offline'));

    await expect(service.checkExpiringLots()).resolves.toBeUndefined();

    expect(Logger.prototype.log).not.toHaveBeenCalled();
    expect(Logger.prototype.error).toHaveBeenCalledWith(
      'Alerta de estoque falhou para a loja "flora"',
      expect.any(Error),
    );
  });
});
