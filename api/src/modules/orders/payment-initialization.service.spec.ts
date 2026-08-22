import {
  BadGatewayException,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import type { ConfigService } from '@nestjs/config';
import { runWithTenant } from 'src/common/tenant-context';
import type { AuditService } from '../audit/audit.service';
import type { OperationalMetricsService } from '../observability/operational-metrics.service';
import type { MercadoPagoService } from '../payments/mercadopago.service';
import type { PaymentLedgerService } from '../payments/payment-ledger.service';
import type { PixService } from '../payments/pix.service';
import type { SettingsService } from '../settings/settings.service';
import type { OrdersRepository } from './orders.repository';
import { PaymentInitializationService } from './payment-initialization.service';
import type { OrderDocument } from './schemas/order.schema';
import { tenantStoreFixture } from 'src/common/tenant-context.fixture';

const ORDER = {
  id: 'order-1',
  total: 12500,
  accessToken: '8f2c9dd4-7938-4c8d-85e3-cfb44a8177bc',
  customerName: 'Ana Silva',
  customerEmail: 'ana@example.com',
  paymentInitializationStatus: 'pending',
  paymentInitializationAttempts: 1,
  pixCode: '',
  gatewayPaymentId: null,
} as unknown as OrderDocument;

const MP_CONFIG = {
  settings: { paymentGateway: 'mercadopago' },
  mercadoPagoAccessToken: 'mp-token',
};

function build() {
  const repo = {
    claimPaymentInitialization: jest.fn().mockResolvedValue(ORDER),
    findById: jest.fn().mockResolvedValue(null),
    completePaymentInitialization: jest
      .fn()
      .mockImplementation((_id, result) => Promise.resolve({ ...ORDER, ...result })),
    failPaymentInitialization: jest.fn().mockResolvedValue(undefined),
    findPaymentInitializationsDue: jest.fn().mockResolvedValue([]),
  } as unknown as OrdersRepository;
  const pix = {
    buildCharge: jest.fn().mockReturnValue({ brcode: 'offline-pix' }),
  } as unknown as PixService;
  const mp = {
    createPixPayment: jest.fn().mockResolvedValue({
      pixCode: 'gateway-pix', paymentId: 'payment-1',
    }),
  } as unknown as MercadoPagoService;
  const settings = {
    getCheckoutSettings: jest.fn().mockResolvedValue(MP_CONFIG),
  } as unknown as SettingsService;
  const audit = { record: jest.fn().mockResolvedValue(undefined) } as unknown as AuditService;
  const config = {
    get: jest.fn().mockReturnValue('https://api.example.com'),
  } as unknown as ConfigService;
  const metrics = {
    paymentFallbackUsed: jest.fn(),
    paymentInitializationRecovered: jest.fn(),
    paymentInitializationFailed: jest.fn(),
  } as unknown as OperationalMetricsService;
  const ledger = {
    markInitialized: jest.fn().mockResolvedValue(undefined),
  } as unknown as PaymentLedgerService;
  const service = new PaymentInitializationService(
    repo, pix, mp, settings, audit, config, metrics, ledger,
  );
  return { service, repo, pix, mp, settings, audit, config, metrics, ledger };
}

const tenant = tenantStoreFixture({
  tenantId: 'tenant-1', slug: 'flora', name: 'Flora & Lis', plan: 'pro',
});

describe('PaymentInitializationService', () => {
  beforeEach(() => {
    jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
    jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
  });

  afterEach(() => jest.restoreAllMocks());

  it('retorna imediatamente quando a cobrança já está pronta', async () => {
    const { service, repo } = build();
    const ready = { ...ORDER, paymentInitializationStatus: 'ready' } as OrderDocument;

    await expect(service.initialize(ready, false)).resolves.toBe(ready);
    expect(repo.claimPaymentInitialization).not.toHaveBeenCalled();
  });

  it('retorna o estado vencedor quando outra instância concluiu o lease', async () => {
    const { service, repo } = build();
    const ready = { ...ORDER, pixCode: 'winner-pix' } as OrderDocument;
    (repo.claimPaymentInitialization as jest.Mock).mockResolvedValue(null);
    (repo.findById as jest.Mock).mockResolvedValue(ready);

    await expect(service.initialize(ORDER, false)).resolves.toBe(ready);
  });

  it('recusa concorrente enquanto o lease ainda está em processamento', async () => {
    const { service, repo } = build();
    (repo.claimPaymentInitialization as jest.Mock).mockResolvedValue(null);

    await expect(service.initialize(ORDER, false))
      .rejects.toBeInstanceOf(ServiceUnavailableException);
  });

  it('cria cobrança idempotente no gateway com webhook tenant-aware', async () => {
    const { service, repo, mp } = build();
    const completed = await runWithTenant(tenant, () =>
      service.initialize(ORDER, true, MP_CONFIG),
    );

    expect(mp.createPixPayment).toHaveBeenCalledWith('mp-token', {
      amount: 12500,
      orderId: ORDER.accessToken,
      customerName: 'Ana Silva',
      customerEmail: 'ana@example.com',
      storeName: 'Flora & Lis',
      notificationUrl: 'https://api.example.com/payments/webhook?tenant=flora',
    });
    expect(repo.completePaymentInitialization).toHaveBeenCalledWith('order-1', {
      pixCode: 'gateway-pix', gatewayPaymentId: 'payment-1',
      paymentRail: 'mercadopago', fallbackUsed: false,
    });
    expect(completed.pixCode).toBe('gateway-pix');
  });

  it('gera Pix direto quando a loja não usa gateway', async () => {
    const { service, pix, mp } = build();
    await runWithTenant(tenant, () => service.initialize(ORDER, false, {
      settings: {
        paymentGateway: 'offline', pixKey: 'pix@example.com',
        pixReceiverName: '', pixCity: 'FORTALEZA',
      },
      mercadoPagoAccessToken: '',
    }));

    expect(pix.buildCharge).toHaveBeenCalledWith({
      amount: 12500,
      txid: '8f2c9dd479384c8d85e3cfb44a8177bc',
      key: 'pix@example.com', receiverName: 'Flora & Lis', city: 'FORTALEZA',
    });
    expect(mp.createPixPayment).not.toHaveBeenCalled();
  });

  it('ativa contingência explícita, métrica e auditoria quando o gateway falha', async () => {
    const { service, mp, metrics, audit } = build();
    (mp.createPixPayment as jest.Mock).mockRejectedValue(new Error('gateway timeout'));

    const result = await runWithTenant(tenant, () => service.initialize(ORDER, false, {
      settings: {
        paymentGateway: 'mercadopago', mercadoPagoOfflineFallbackEnabled: true,
        pixKey: 'pix@example.com',
      },
      mercadoPagoAccessToken: 'mp-token',
    }));

    expect(result.paymentRail).toBe('pix_offline');
    expect(metrics.paymentFallbackUsed).toHaveBeenCalledTimes(1);
    expect(audit.record).toHaveBeenCalledWith(expect.objectContaining({
      action: 'order.payment_fallback', entityId: 'order-1',
    }));
  });

  it('persiste falha, aplica backoff, remove bearer do erro e expõe mensagem segura', async () => {
    jest.useFakeTimers().setSystemTime(new Date('2026-08-02T12:00:00Z'));
    const { service, repo, mp, metrics, audit } = build();
    (repo.claimPaymentInitialization as jest.Mock).mockResolvedValue({
      ...ORDER, paymentInitializationAttempts: 3,
    });
    (mp.createPixPayment as jest.Mock).mockRejectedValue(
      new Error('upstream Bearer secret-token unavailable'),
    );

    await expect(service.initialize(ORDER, false, MP_CONFIG))
      .rejects.toBeInstanceOf(BadGatewayException);
    expect(repo.failPaymentInitialization).toHaveBeenCalledWith(
      'order-1', 'upstream Bearer [redacted] unavailable',
      new Date('2026-08-02T12:02:00Z'),
    );
    expect(metrics.paymentInitializationFailed).toHaveBeenCalledTimes(1);
    expect(audit.record).toHaveBeenCalledWith(expect.objectContaining({
      action: 'order.payment_initialization_failed',
      summary: expect.not.stringContaining('secret-token'),
    }));
    jest.useRealTimers();
  });

  it('trata falha de persistência como retry sem duplicar semântica da cobrança', async () => {
    const { service, repo } = build();
    (repo.completePaymentInitialization as jest.Mock).mockResolvedValue(null);

    await expect(service.initialize(ORDER, false, MP_CONFIG))
      .rejects.toBeInstanceOf(BadGatewayException);
    expect(repo.failPaymentInitialization).toHaveBeenCalledWith(
      'order-1', expect.stringMatching(/não pôde ser persistida/), expect.any(Date),
    );
  });

  it.each([
    ['credencial ausente', '', { pixCode: 'gateway-pix', paymentId: 'payment-1' }],
    ['resposta incompleta', 'mp-token', { pixCode: '', paymentId: 'payment-1' }],
  ])('agenda retry quando há %s', async (_case, token, gatewayResult) => {
    const { service, repo, mp } = build();
    (mp.createPixPayment as jest.Mock).mockResolvedValue(gatewayResult);

    await expect(service.initialize(ORDER, false, {
      settings: { paymentGateway: 'mercadopago' },
      mercadoPagoAccessToken: token,
    })).rejects.toBeInstanceOf(BadGatewayException);
    expect(repo.failPaymentInitialization).toHaveBeenCalledTimes(1);
  });

  it('registra recuperação quando um retry posterior conclui', async () => {
    const { service, repo, metrics, audit } = build();
    (repo.claimPaymentInitialization as jest.Mock).mockResolvedValue({
      ...ORDER, paymentInitializationAttempts: 2,
    });

    await service.initialize(ORDER, false, MP_CONFIG);
    expect(metrics.paymentInitializationRecovered).toHaveBeenCalledTimes(1);
    expect(audit.record).toHaveBeenCalledWith(expect.objectContaining({
      action: 'order.payment_initialization_recovered',
    }));
  });

  it('recupera todos os vencidos e continua após falha individual', async () => {
    const { service, repo } = build();
    const second = { ...ORDER, id: 'order-2' } as OrderDocument;
    (repo.findPaymentInitializationsDue as jest.Mock).mockResolvedValue([ORDER, second]);
    const initialize = jest.spyOn(service, 'initialize')
      .mockRejectedValueOnce(new Error('temporário'))
      .mockResolvedValueOnce(second);

    await expect(service.recoverDue(10)).resolves.toBeUndefined();
    expect(repo.findPaymentInitializationsDue).toHaveBeenCalledWith(10);
    expect(initialize).toHaveBeenCalledTimes(2);
  });

  it('informa ao ledger o trilho e a referência da cobrança criada', async () => {
    const { service, ledger } = build();

    await service.initialize(ORDER, true, MP_CONFIG);

    expect(ledger.markInitialized).toHaveBeenCalledWith(
      ORDER.id,
      'mercadopago',
      'payment-1',
    );
  });
});
