import type { Model } from 'mongoose';
import { PaymentWebhookService } from './payment-webhook.service';
import type { PaymentWebhookEventDocument } from './schemas/payment-webhook-event.schema';
import type { SettingsService } from '../settings/settings.service';
import type { OrderStatusService } from '../orders/order-status.service';
import type { PaymentInitializationService } from '../orders/payment-initialization.service';
import type { OrdersRepository } from '../orders/orders.repository';
import type { TenantsService } from '../tenants/tenants.service';
import type { MercadoPagoService } from './mercadopago.service';

function query<T>(value: T) {
  return { exec: jest.fn().mockResolvedValue(value) };
}

function listQuery<T>(value: T) {
  const result: Record<string, jest.Mock> = {};
  result.sort = jest.fn(() => result);
  result.limit = jest.fn(() => result);
  result.select = jest.fn(() => result);
  result.lean = jest.fn(() => result);
  result.exec = jest.fn().mockResolvedValue(value);
  return result;
}

function build() {
  const event = { _id: 'event-1', id: 'event-1', attempts: 1 };
  const events = {
    findOneAndUpdate: jest
      .fn()
      .mockReturnValueOnce(query(event)) // inbox upsert
      .mockReturnValueOnce(query(event)), // lease
    updateOne: jest.fn().mockImplementation(() => query({ modifiedCount: 1 })),
    find: jest.fn().mockReturnValue(listQuery([])),
  } as unknown as Model<PaymentWebhookEventDocument>;
  const settings = {
    getMercadoPagoAccessToken: jest.fn().mockResolvedValue('mp-token'),
  } as unknown as SettingsService;
  const orderStatus = {
    updateStatusByGatewayReference: jest.fn().mockResolvedValue(undefined),
    recoverRefundCancellations: jest.fn().mockResolvedValue(undefined),
  } as unknown as OrderStatusService;
  const paymentInitialization = {
    recoverDue: jest.fn().mockResolvedValue(undefined),
  } as unknown as PaymentInitializationService;
  const orderRepo = {
    findPaymentsDueForReconciliation: jest.fn().mockResolvedValue([]),
    markPaymentChecked: jest.fn().mockResolvedValue(undefined),
  } as unknown as OrdersRepository;
  const tenants = {
    listActive: jest.fn().mockResolvedValue([]),
  } as unknown as TenantsService;
  const mercadoPago = {
    getPaymentInfo: jest.fn().mockResolvedValue({
      orderId: 'order-token',
      status: 'approved',
      transactionAmount: 15000,
    }),
  } as unknown as MercadoPagoService;
  const service = new PaymentWebhookService(
    events,
    settings,
    orderStatus,
    paymentInitialization,
    orderRepo,
    tenants,
    mercadoPago,
  );
  return {
    service, events, settings, orderStatus, paymentInitialization,
    orderRepo, tenants, mercadoPago, event,
  };
}

describe('PaymentWebhookService', () => {
  it('persiste antes de processar e aplica um único efeito financeiro', async () => {
    const { service, events, orderStatus } = build();

    await service.receive('payment-1');

    expect(events.findOneAndUpdate).toHaveBeenNthCalledWith(
      1,
      { providerPaymentId: 'payment-1' },
      expect.objectContaining({ $setOnInsert: expect.objectContaining({ state: 'pending' }) }),
      expect.objectContaining({ upsert: true }),
    );
    expect(orderStatus.updateStatusByGatewayReference).toHaveBeenCalledTimes(1);
    expect(orderStatus.updateStatusByGatewayReference).toHaveBeenCalledWith(
      'order-token',
      'approved',
      'payment-1',
      15000,
    );
  });

  it('replay sem conseguir o lease não repete o efeito', async () => {
    const { service, events, orderStatus } = build();
    (events.findOneAndUpdate as jest.Mock)
      .mockReset()
      .mockReturnValueOnce(query({ id: 'inbox' }))
      .mockReturnValueOnce(query(null));

    await service.receive('payment-1');

    expect(orderStatus.updateStatusByGatewayReference).not.toHaveBeenCalled();
  });

  it('tolera corrida de upsert pelo índice único e continua o processamento', async () => {
    const { service, events, orderStatus, event } = build();
    (events.findOneAndUpdate as jest.Mock)
      .mockReset()
      .mockReturnValueOnce({ exec: jest.fn().mockRejectedValue({ code: 11000 }) })
      .mockReturnValueOnce(query(event));

    await service.receive('payment-1');

    expect(events.updateOne).toHaveBeenCalledWith(
      { providerPaymentId: 'payment-1' },
      { $set: { lastReceivedAt: expect.any(Date) } },
    );
    expect(orderStatus.updateStatusByGatewayReference).toHaveBeenCalledTimes(1);
  });

  it('falha fica durável com backoff e segredo redigido', async () => {
    jest.useFakeTimers().setSystemTime(new Date('2026-08-01T12:00:00Z'));
    const { service, events, mercadoPago } = build();
    (mercadoPago.getPaymentInfo as jest.Mock).mockRejectedValue(
      new Error('gateway recusou Bearer super-secreto'),
    );

    await service.receive('payment-1');

    expect(events.updateOne).toHaveBeenLastCalledWith(
      { _id: 'event-1', state: 'processing' },
      { $set: expect.objectContaining({
        state: 'failed',
        lastError: 'gateway recusou Bearer [redacted]',
        nextAttemptAt: new Date('2026-08-01T12:00:30Z'),
      }) },
    );
    jest.useRealTimers();
  });

  it('status não terminal é observado sem alterar o pedido', async () => {
    const { service, events, mercadoPago, orderStatus } = build();
    (mercadoPago.getPaymentInfo as jest.Mock).mockResolvedValue({
      orderId: 'order-token', status: 'pending', transactionAmount: 15000,
    });

    await service.receive('payment-pending');

    expect(orderStatus.updateStatusByGatewayReference).not.toHaveBeenCalled();
    expect(events.updateOne).toHaveBeenLastCalledWith(
      { _id: 'event-1', state: 'processing' },
      { $set: expect.objectContaining({ state: 'processed', observedStatus: 'pending' }) },
    );
  });

  it.each([
    ['gateway sem configuração', null, null, 'Mercado Pago não configurado'],
    ['pagamento sem pedido', 'mp-token', { status: 'approved', orderId: null }, 'sem referência'],
  ])('persiste falha quando %s', async (_name, token, info, message) => {
    const { service, events, settings, mercadoPago, orderStatus } = build();
    (settings.getMercadoPagoAccessToken as jest.Mock).mockResolvedValue(token);
    if (info) (mercadoPago.getPaymentInfo as jest.Mock).mockResolvedValue(info);

    await service.receive('payment-invalid');

    expect(orderStatus.updateStatusByGatewayReference).not.toHaveBeenCalled();
    expect(events.updateOne).toHaveBeenLastCalledWith(
      { _id: 'event-1', state: 'processing' },
      { $set: expect.objectContaining({ state: 'failed', lastError: expect.stringMatching(message) }) },
    );
  });

  it('propaga erro de persistência que não seja corrida de índice único', async () => {
    const { service, events } = build();
    (events.findOneAndUpdate as jest.Mock)
      .mockReset()
      .mockReturnValueOnce({ exec: jest.fn().mockRejectedValue({ code: 12345 }) });

    await expect(service.receive('payment-1')).rejects.toEqual({ code: 12345 });
    expect(events.updateOne).not.toHaveBeenCalled();
  });

  it.each(['rejected', 'cancelled'])('aplica status terminal %s ao pedido', async (status) => {
    const { service, mercadoPago, orderStatus } = build();
    (mercadoPago.getPaymentInfo as jest.Mock).mockResolvedValue({
      orderId: 'order-token', status, transactionAmount: 15000,
    });
    await service.receive(`payment-${status}`);
    expect(orderStatus.updateStatusByGatewayReference).toHaveBeenCalledWith(
      'order-token', status, `payment-${status}`, 15000,
    );
  });

  it('limita backoff a uma hora e normaliza erro desconhecido', async () => {
    jest.useFakeTimers().setSystemTime(new Date('2026-08-01T12:00:00Z'));
    const { service, events, mercadoPago } = build();
    (events.findOneAndUpdate as jest.Mock)
      .mockReset()
      .mockReturnValueOnce(query({ _id: 'inbox' }))
      .mockReturnValueOnce(query({ _id: 'event-1', attempts: 20 }));
    (mercadoPago.getPaymentInfo as jest.Mock).mockRejectedValue({ code: 500 });
    await service.receive('payment-unknown');
    expect(events.updateOne).toHaveBeenLastCalledWith(
      { _id: 'event-1', state: 'processing' },
      { $set: expect.objectContaining({
        lastError: 'Erro desconhecido.',
        nextAttemptAt: new Date('2026-08-01T13:00:00Z'),
      }) },
    );
    jest.useRealTimers();
  });

  it('replay processa eventos vencidos e continua após falha individual', async () => {
    const { service, events, tenants } = build();
    (tenants.listActive as jest.Mock).mockResolvedValue([{
      id: '507f1f77bcf86cd799439011', slug: 'flora', name: 'Flora', plan: 'pro',
    }]);
    (events.find as jest.Mock).mockReturnValue(listQuery([
      { providerPaymentId: 'p1' }, { providerPaymentId: 'p2' },
    ]));
    const processOne = jest.spyOn(service as never, 'processOne' as never)
      .mockRejectedValueOnce(new Error('temporário') as never)
      .mockResolvedValueOnce(true as never);

    await service.replayPending();
    expect(processOne).toHaveBeenCalledTimes(2);
  });

  it('impede duas execuções simultâneas de cada worker', async () => {
    const { service, tenants } = build();
    for (const [flag, method] of [
      ['replayRunning', 'replayPending'],
      ['reconciliationRunning', 'reconcilePendingPayments'],
      ['refundRecoveryRunning', 'recoverRefunds'],
      ['initializationRecoveryRunning', 'recoverPaymentInitializations'],
    ] as const) {
      (service as unknown as Record<string, unknown>)[flag] = true;
      await service[method]();
    }
    expect(tenants.listActive).not.toHaveBeenCalled();
  });

  it('reconcilia somente pedidos com referência e marca consulta concluída', async () => {
    const { service, tenants, orderRepo } = build();
    (tenants.listActive as jest.Mock).mockResolvedValue([{
      id: '507f1f77bcf86cd799439011', slug: 'flora', name: 'Flora', plan: 'pro',
    }]);
    (orderRepo.findPaymentsDueForReconciliation as jest.Mock).mockResolvedValue([
      { id: 'o0', gatewayPaymentId: null },
      { id: 'o1', gatewayPaymentId: 'p1' },
    ]);
    jest.spyOn(service, 'receive').mockResolvedValue(undefined);

    await service.reconcilePendingPayments();
    expect(service.receive).toHaveBeenCalledWith('p1');
    expect(orderRepo.markPaymentChecked).toHaveBeenCalledWith('o1', expect.any(Date));
  });

  it('recupera reembolsos e inicializações tenant por tenant', async () => {
    const {
      service, tenants, orderStatus, paymentInitialization,
    } = build();
    (tenants.listActive as jest.Mock).mockResolvedValue([{
      id: '507f1f77bcf86cd799439011', slug: 'flora', name: 'Flora', plan: 'pro',
    }]);

    await service.recoverRefunds();
    await service.recoverPaymentInitializations();
    expect(orderStatus.recoverRefundCancellations).toHaveBeenCalledTimes(1);
    expect(paymentInitialization.recoverDue).toHaveBeenCalledTimes(1);
  });
});
