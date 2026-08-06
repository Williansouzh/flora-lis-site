import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { currentTenantId } from 'src/common/tenant-context';
import type { CronLockService } from 'src/common/scheduling/cron-lock.service';
import type { MailService } from '../mail/mail.service';
import type { CouponAutomationService } from '../coupons/coupon-automation.service';
import type { LoyaltyProgramService } from '../loyalty/loyalty-program.service';
import type { TenantDocument } from '../tenants/schemas/tenant.schema';
import type { TenantsService } from '../tenants/tenants.service';
import { AbandonedOrderService } from './abandoned-order.service';
import type { OrdersRepository } from './orders.repository';

function tenant(overrides: Record<string, unknown> = {}) {
  return {
    id: 'tenant-1',
    slug: 'flora',
    name: 'Flora',
    plan: 'pro',
    ...overrides,
  } as unknown as TenantDocument;
}

function order(overrides: Record<string, unknown> = {}) {
  return {
    id: 'order-1',
    customerEmail: 'customer@example.com',
    customerName: 'Cliente',
    accessToken: 'safe-token',
    ...overrides,
  };
}

function setup(options: { domain?: string; executeLock?: boolean } = {}) {
  const orders = {
    findAbandonedUnpaid: jest.fn().mockResolvedValue([]),
    markRecoverySent: jest.fn().mockResolvedValue(undefined),
  };
  const tenants = { listActive: jest.fn().mockResolvedValue([]) };
  const mail = { sendCartRecovery: jest.fn().mockResolvedValue(undefined) };
  const locks = {
    run: jest.fn().mockImplementation(
      async (_name: string, _ttl: number, task: () => Promise<void>) => {
        if (options.executeLock === false) return false;
        await task();
        return true;
      },
    ),
  };
  const config = {
    get: jest.fn().mockReturnValue(options.domain),
  } as unknown as ConfigService;
  // Programa desligado: o lembrete sai sem cupom, como sempre saiu.
  const couponAutomation = {
    ensurePersonalCoupon: jest.fn().mockResolvedValue(null),
  };
  const programs = { getActive: jest.fn().mockResolvedValue(null) };
  const service = new AbandonedOrderService(
    orders as unknown as OrdersRepository,
    tenants as unknown as TenantsService,
    mail as unknown as MailService,
    couponAutomation as unknown as CouponAutomationService,
    programs as unknown as LoyaltyProgramService,
    locks as unknown as CronLockService,
    config,
  );
  return { service, orders, tenants, mail, locks, couponAutomation, programs };
}

describe('AbandonedOrderService', () => {
  const now = new Date('2026-08-02T12:00:00.000Z');

  beforeEach(() => {
    jest.useFakeTimers().setSystemTime(now);
    jest.spyOn(Logger.prototype, 'error').mockImplementation();
    jest.spyOn(Logger.prototype, 'log').mockImplementation();
  });

  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it('coordena cada tick com o lock distribuído', async () => {
    const { service, locks } = setup();

    await service.recover();

    expect(locks.run).toHaveBeenCalledWith(
      'orders:abandoned-recovery',
      15 * 60_000,
      expect.any(Function),
    );
  });

  it('não consulta tenants quando outra réplica detém o lock', async () => {
    const { service, tenants } = setup({ executeLock: false });

    await service.recover();

    expect(tenants.listActive).not.toHaveBeenCalled();
  });

  it('envia lembrete no contexto do tenant e marca o pedido depois do envio', async () => {
    const { service, tenants, orders, mail } = setup({
      domain: 'shops.example.com',
    });
    tenants.listActive.mockResolvedValue([tenant()]);
    orders.findAbandonedUnpaid.mockImplementation(async (cutoff: Date) => {
      expect(currentTenantId()).toBe('tenant-1');
      expect(cutoff).toEqual(new Date('2026-08-02T09:00:00.000Z'));
      return [order()];
    });

    await service.recover();

    expect(mail.sendCartRecovery).toHaveBeenCalledWith(
      'customer@example.com',
      {
        name: 'Cliente',
        storeName: 'Flora',
        orderUrl:
          'https://flora.shops.example.com/checkout/sucesso/order-1?token=safe-token',
      },
    );
    expect(orders.markRecoverySent).toHaveBeenCalledWith('order-1');
    expect(mail.sendCartRecovery.mock.invocationCallOrder[0]).toBeLessThan(
      orders.markRecoverySent.mock.invocationCallOrder[0],
    );
    expect(Logger.prototype.log).toHaveBeenCalledWith(
      'Loja "flora": 1 lembrete(s) de pagamento enviado(s).',
    );
  });

  it('anexa cupom pessoal quando a loja liga o incentivo', async () => {
    const { service, tenants, orders, mail, programs, couponAutomation } =
      setup();
    tenants.listActive.mockResolvedValue([tenant()]);
    orders.findAbandonedUnpaid.mockResolvedValue([order()]);
    programs.getActive.mockResolvedValue({
      automation: { abandonedCartPercent: 10, abandonedCartValidDays: 3 },
    });
    couponAutomation.ensurePersonalCoupon.mockResolvedValue({
      code: 'VOLTEA1B2C3',
      type: 'percent',
      value: 10,
    });

    await service.recover();

    expect(couponAutomation.ensurePersonalCoupon).toHaveBeenCalledWith({
      email: 'customer@example.com',
      ruleType: 'abandoned_cart',
      percent: 10,
      validForDays: 3,
    });
    expect(mail.sendCartRecovery).toHaveBeenCalledWith(
      'customer@example.com',
      expect.objectContaining({
        couponCode: 'VOLTEA1B2C3',
        couponLabel: '10% de desconto',
      }),
    );
  });

  it('percentual zerado mantém o lembrete sem desconto', async () => {
    const { service, tenants, orders, mail, programs, couponAutomation } =
      setup();
    tenants.listActive.mockResolvedValue([tenant()]);
    orders.findAbandonedUnpaid.mockResolvedValue([order()]);
    // Programa ligado, incentivo desligado: a maior parte dos "abandonos" é
    // Pix que o cliente paga meia hora depois — dar desconto a todos eles é
    // queimar margem em quem já ia comprar.
    programs.getActive.mockResolvedValue({
      automation: { abandonedCartPercent: 0, abandonedCartValidDays: 3 },
    });

    await service.recover();

    expect(couponAutomation.ensurePersonalCoupon).not.toHaveBeenCalled();
    expect(mail.sendCartRecovery).toHaveBeenCalledWith(
      'customer@example.com',
      expect.objectContaining({ couponCode: undefined, couponLabel: undefined }),
    );
  });

  it('prioriza domínio próprio e usa saudação defensiva', async () => {
    const { service, tenants, orders, mail } = setup();
    tenants.listActive.mockResolvedValue([
      tenant({ customDomain: 'flores.example.org' }),
    ]);
    orders.findAbandonedUnpaid.mockResolvedValue([
      order({ customerName: '', accessToken: 'token-2' }),
    ]);

    await service.recover();

    expect(mail.sendCartRecovery).toHaveBeenCalledWith(
      'customer@example.com',
      expect.objectContaining({
        name: 'cliente',
        orderUrl:
          'https://flores.example.org/checkout/sucesso/order-1?token=token-2',
      }),
    );
  });

  it('não envia nem registra marcação quando não há pedidos elegíveis', async () => {
    const { service, tenants, orders, mail } = setup();
    tenants.listActive.mockResolvedValue([tenant()]);

    await service.recover();

    expect(mail.sendCartRecovery).not.toHaveBeenCalled();
    expect(orders.markRecoverySent).not.toHaveBeenCalled();
    expect(Logger.prototype.log).not.toHaveBeenCalled();
  });

  it('ignora defensivamente pedido sem e-mail e registra somente envios reais', async () => {
    const { service, tenants, orders, mail } = setup();
    tenants.listActive.mockResolvedValue([tenant()]);
    orders.findAbandonedUnpaid.mockResolvedValue([
      order({ id: 'without-email', customerEmail: '' }),
      order({ id: 'with-email' }),
    ]);

    await service.recover();

    expect(mail.sendCartRecovery).toHaveBeenCalledTimes(1);
    expect(orders.markRecoverySent).toHaveBeenCalledTimes(1);
    expect(orders.markRecoverySent).toHaveBeenCalledWith('with-email');
    expect(Logger.prototype.log).toHaveBeenCalledWith(
      'Loja "flora": 1 lembrete(s) de pagamento enviado(s).',
    );
  });

  it('isola falha de uma loja e continua processando a seguinte', async () => {
    const { service, tenants, orders, mail } = setup();
    tenants.listActive.mockResolvedValue([
      tenant({ id: 'tenant-a', slug: 'tenant-a', name: 'Tenant A' }),
      tenant({ id: 'tenant-b', slug: 'tenant-b', name: 'Tenant B' }),
    ]);
    orders.findAbandonedUnpaid
      .mockRejectedValueOnce(new Error('tenant-a offline'))
      .mockResolvedValueOnce([order({ id: 'order-b' })]);

    await service.recover();

    expect(orders.findAbandonedUnpaid).toHaveBeenCalledTimes(2);
    expect(mail.sendCartRecovery).toHaveBeenCalledTimes(1);
    expect(orders.markRecoverySent).toHaveBeenCalledWith('order-b');
    expect(Logger.prototype.error).toHaveBeenCalledWith(
      'Recuperação de pedidos falhou para a loja "tenant-a"',
      expect.any(Error),
    );
  });

  it('não marca como enviado quando o provedor de e-mail falha', async () => {
    const { service, tenants, orders, mail } = setup();
    tenants.listActive.mockResolvedValue([tenant()]);
    orders.findAbandonedUnpaid.mockResolvedValue([order()]);
    mail.sendCartRecovery.mockRejectedValue(new Error('smtp offline'));

    await expect(service.recover()).resolves.toBeUndefined();

    expect(orders.markRecoverySent).not.toHaveBeenCalled();
    expect(Logger.prototype.error).toHaveBeenCalledWith(
      'Recuperação de pedidos falhou para a loja "flora"',
      expect.any(Error),
    );
  });
});
