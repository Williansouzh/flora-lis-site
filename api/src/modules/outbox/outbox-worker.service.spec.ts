import type { Model } from 'mongoose';
import { OutboxWorkerService } from './outbox-worker.service';
import type { OutboxEventDocument } from './schemas/outbox-event.schema';
import type { OrdersRepository } from '../orders/orders.repository';
import type { StockService } from '../stock/stock.service';
import type { NotificationsService } from '../notifications/notifications.service';
import type { NotificationDeliveryService } from '../communications/notification-delivery.service';
import type { TenantsService } from '../tenants/tenants.service';
import type { TransactionRunner } from 'src/common/transaction.runner';
import type { FiscalService } from '../fiscal/fiscal.service';
import type { IntegrationsService } from '../integrations/integrations.service';
import type { FinanceService } from '../finance/finance.service';
import type { OrderLoyaltyService } from '../orders/order-loyalty.service';
import type { AnalyticsProjectionService } from '../analytics/analytics-projection.service';

function query<T>(value: T) {
  return { exec: jest.fn().mockResolvedValue(value) };
}

function build(overrides: Partial<OutboxEventDocument> = {}) {
  const event = {
    _id: 'event-1',
    id: 'event-1',
    aggregateId: 'order-1',
    deduplicationKey: 'dedup-1',
    type: 'order.status_changed',
    attempts: 1,
    payload: { status: 'confirmado' },
    completedSteps: [],
    ...overrides,
  } as unknown as OutboxEventDocument;
  const events = {
    findOneAndUpdate: jest.fn().mockReturnValue(query(event)),
    findOne: jest.fn().mockReturnValue({
      session: jest.fn().mockReturnThis(),
      exec: jest.fn().mockResolvedValue(event),
    }),
    updateOne: jest.fn().mockImplementation(() => query({ modifiedCount: 1 })),
  } as unknown as Model<OutboxEventDocument>;
  const order = {
    id: 'order-1', customerName: 'Ana', customerEmail: null,
    origin: 'storefront', status: 'confirmado', paymentStatus: 'approved',
    total: 15000,
    items: [{ name: 'Rosas', quantity: 1, unitPrice: 15000 }],
    accessToken: 'access',
  };
  const orders = { findById: jest.fn().mockResolvedValue(order) } as unknown as OrdersRepository;
  const stock = { recordSales: jest.fn().mockResolvedValue(undefined) } as unknown as StockService;
  const notifications = {
    orderCreated: jest.fn().mockResolvedValue(undefined),
    orderStatusChanged: jest.fn().mockResolvedValue(undefined),
  } as unknown as NotificationsService;
  const notificationDelivery = {
    enqueueOrderEmail: jest.fn().mockResolvedValue(null),
  } as unknown as NotificationDeliveryService;
  const tenants = { listActive: jest.fn().mockResolvedValue([]) } as unknown as TenantsService;
  const tx = {
    run: jest.fn().mockImplementation((fn: (session?: undefined) => unknown) => fn(undefined)),
  } as unknown as TransactionRunner;
  const fiscal = { emit: jest.fn().mockResolvedValue(undefined) } as unknown as FiscalService;
  const integrations = { deliver: jest.fn().mockResolvedValue(undefined) } as unknown as IntegrationsService;
  const finance = { ensureOrderReceivable: jest.fn().mockResolvedValue(undefined) } as unknown as FinanceService;
  const orderLoyalty = {
    applyStatusChange: jest.fn().mockResolvedValue(undefined),
  } as unknown as OrderLoyaltyService;
  const analytics = {
    consume: jest.fn().mockResolvedValue(undefined),
  } as unknown as AnalyticsProjectionService;
  const service = new OutboxWorkerService(
    events, orders, stock, notifications, notificationDelivery, tenants, tx,
    fiscal, integrations, finance, orderLoyalty, analytics,
  );
  return {
    service, events, orders, stock, notifications, notificationDelivery,
    integrations, finance, fiscal, tx, orderLoyalty, analytics,
  };
}

describe('OutboxWorkerService', () => {
  it('sem lease não executa efeito observável', async () => {
    const { service, events, notifications, integrations, finance } = build();
    (events.findOneAndUpdate as jest.Mock).mockReturnValue(query(null));

    await service.processEventNow('event-1');

    expect(finance.ensureOrderReceivable).not.toHaveBeenCalled();
    expect(notifications.orderStatusChanged).not.toHaveBeenCalled();
    expect(integrations.deliver).not.toHaveBeenCalled();
  });

  it('replay pula etapas já concluídas e finaliza sem duplicá-las', async () => {
    const { service, events, notifications, integrations, finance } = build({
      completedSteps: ['finance', 'notification', 'email', 'webhook'],
    });

    await service.processEventNow('event-1');

    expect(finance.ensureOrderReceivable).not.toHaveBeenCalled();
    expect(notifications.orderStatusChanged).not.toHaveBeenCalled();
    expect(integrations.deliver).not.toHaveBeenCalled();
    expect(events.updateOne).toHaveBeenLastCalledWith(
      { _id: 'event-1', state: 'processing' },
      { $set: expect.objectContaining({ state: 'processed', lastError: '' }) },
    );
  });

  it('persiste cada checkpoint antes de seguir ao próximo efeito', async () => {
    const { service, events, notifications, integrations, finance, orderLoyalty } =
      build();

    await service.processEventNow('event-1');

    expect(finance.ensureOrderReceivable).toHaveBeenCalledTimes(1);
    expect(notifications.orderStatusChanged).toHaveBeenCalledTimes(1);
    expect(orderLoyalty.applyStatusChange).toHaveBeenCalledTimes(1);
    expect(integrations.deliver).toHaveBeenCalledTimes(1);
    const steps = (events.updateOne as jest.Mock).mock.calls
      .map((call) => call[1]?.$addToSet?.completedSteps)
      .filter(Boolean);
    expect(steps).toEqual([
      'finance',
      'notification',
      'email',
      'loyalty',
      'webhook',
    ]);
  });

  it('falha é reagendada e não vaza bearer token', async () => {
    jest.useFakeTimers().setSystemTime(new Date('2026-08-01T12:00:00Z'));
    const { service, events, finance, notifications } = build();
    (finance.ensureOrderReceivable as jest.Mock).mockRejectedValue(
      new Error('erro Bearer token-privado'),
    );

    await service.processEventNow('event-1');

    expect(notifications.orderStatusChanged).not.toHaveBeenCalled();
    expect(events.updateOne).toHaveBeenLastCalledWith(
      { _id: 'event-1', state: 'processing' },
      { $set: expect.objectContaining({
        state: 'failed',
        lastError: 'erro Bearer [redacted]',
        nextAttemptAt: new Date('2026-08-01T12:00:30Z'),
      }) },
    );
    jest.useRealTimers();
  });

  it('evento fiscal usa somente o adapter fiscal e encerra', async () => {
    const { service, events, fiscal, notifications, integrations, finance } = build({
      type: 'fiscal.emit',
    });

    await service.processEventNow('event-1');

    expect(fiscal.emit).toHaveBeenCalledTimes(1);
    expect(finance.ensureOrderReceivable).not.toHaveBeenCalled();
    expect(notifications.orderStatusChanged).not.toHaveBeenCalled();
    expect(integrations.deliver).not.toHaveBeenCalled();
    expect(events.updateOne).toHaveBeenLastCalledWith(
      { _id: 'event-1', state: 'processing' },
      { $set: expect.objectContaining({ state: 'processed' }) },
    );
  });

  it('evento de variant é entregue sem tentar carregar pedido', async () => {
    const { service, events, orders, integrations, finance } = build({
      aggregateId: 'product-1',
      type: 'catalog.variant.created',
      payload: {
        productId: 'product-1',
        variantId: 'var_111111111111111111111111',
      },
    });

    await service.processEventNow('event-1');

    expect(orders.findById).not.toHaveBeenCalled();
    expect(finance.ensureOrderReceivable).not.toHaveBeenCalled();
    expect(integrations.deliver).toHaveBeenCalledWith(
      'catalog.variant.created',
      expect.objectContaining({ productId: 'product-1' }),
      'dedup-1',
    );
    expect(events.updateOne).toHaveBeenLastCalledWith(
      { _id: 'event-1', state: 'processing' },
      { $set: expect.objectContaining({ state: 'processed' }) },
    );
  });

  it('evento de InventoryItem é entregue sem tentar carregar pedido', async () => {
    const { service, events, orders, integrations, stock } = build({
      aggregateId: 'inventory-item-1',
      type: 'inventory.item.created',
      payload: { inventoryItemId: 'inventory-item-1', unit: 'stem' },
    });

    await service.processEventNow('event-1');

    expect(orders.findById).not.toHaveBeenCalled();
    expect(stock.recordSales).not.toHaveBeenCalled();
    expect(integrations.deliver).toHaveBeenCalledWith(
      'inventory.item.created',
      expect.objectContaining({ inventoryItemId: 'inventory-item-1' }),
      'dedup-1',
    );
    expect(events.updateOne).toHaveBeenLastCalledWith(
      { _id: 'event-1', state: 'processing' },
      { $set: expect.objectContaining({ state: 'processed' }) },
    );
  });

  it('evento de composição é entregue sem executar fluxo de pedido', async () => {
    const { service, events, orders, integrations, stock } = build({
      aggregateId: 'composition-1',
      type: 'composition.version.published',
      payload: {
        compositionId: 'composition-1',
        variantId: 'var_111111111111111111111111',
        publishedVersion: 1,
      },
    });

    await service.processEventNow('event-1');

    expect(orders.findById).not.toHaveBeenCalled();
    expect(stock.recordSales).not.toHaveBeenCalled();
    expect(integrations.deliver).toHaveBeenCalledWith(
      'composition.version.published',
      expect.objectContaining({ compositionId: 'composition-1' }),
      'dedup-1',
    );
    expect(events.updateOne).toHaveBeenLastCalledWith(
      { _id: 'event-1', state: 'processing' },
      { $set: expect.objectContaining({ state: 'processed' }) },
    );
  });

  it('evento de coleção é entregue sem executar fluxo de pedido', async () => {
    const { service, events, orders, integrations } = build({
      aggregateId: 'collection-1',
      type: 'catalog.collection.membership-changed',
      payload: { collectionId: 'collection-1', productIds: ['product-1'] },
    });

    await service.processEventNow('event-1');

    expect(orders.findById).not.toHaveBeenCalled();
    expect(integrations.deliver).toHaveBeenCalledWith(
      'catalog.collection.membership-changed',
      expect.objectContaining({ collectionId: 'collection-1' }),
      'dedup-1',
    );
    expect(events.updateOne).toHaveBeenLastCalledWith(
      { _id: 'event-1', state: 'processing' },
      { $set: expect.objectContaining({ state: 'processed' }) },
    );
  });

  it('pedido removido deixa o evento recuperável sem executar adapters', async () => {
    const { service, events, orders, notifications, integrations, finance } = build();
    (orders.findById as jest.Mock).mockResolvedValue(null);

    await service.processEventNow('event-1');

    expect(finance.ensureOrderReceivable).not.toHaveBeenCalled();
    expect(notifications.orderStatusChanged).not.toHaveBeenCalled();
    expect(integrations.deliver).not.toHaveBeenCalled();
    expect(events.updateOne).toHaveBeenLastCalledWith(
      { _id: 'event-1', state: 'processing' },
      { $set: expect.objectContaining({
        state: 'failed', lastError: 'Pedido referenciado pela outbox não existe.',
      }) },
    );
  });

  it('snapshot de status inválido falha fechado antes da notificação', async () => {
    const { service, events, notifications, integrations } = build({
      payload: { status: 'inventado' },
      completedSteps: ['finance'],
    });

    await service.processEventNow('event-1');

    expect(notifications.orderStatusChanged).not.toHaveBeenCalled();
    expect(integrations.deliver).not.toHaveBeenCalled();
    expect(events.updateOne).toHaveBeenLastCalledWith(
      { _id: 'event-1', state: 'processing' },
      { $set: expect.objectContaining({ state: 'failed', lastError: 'Status inválido na outbox.' }) },
    );
  });

  it('order.created grava ledger na transação e registra a confirmação', async () => {
    const saleEntry = {
      productId: 'product-1', productName: 'Rosas', quantity: 1, resultingStock: 4,
    };
    const { service, events, orders, stock, notifications, notificationDelivery, tx } = build({
      type: 'order.created',
      payload: { saleEntries: [saleEntry] },
    });
    (orders.findById as jest.Mock).mockResolvedValue({
      id: 'order-1', customerName: 'Ana', customerEmail: 'ana@example.com',
      origin: 'storefront', status: 'pendente', paymentStatus: 'pending',
      total: 15000, accessToken: 'access',
      items: [{ name: 'Rosas', quantity: 1, unitPrice: 15000 }],
    });

    await service.processEventNow('event-1');

    expect(tx.run).toHaveBeenCalledTimes(1);
    expect(stock.recordSales).toHaveBeenCalledWith('order-1', [saleEntry], undefined);
    expect(notifications.orderCreated).toHaveBeenCalledTimes(1);
    expect(notificationDelivery.enqueueOrderEmail).toHaveBeenCalledWith({
      eventType: 'order.created',
      orderId: 'order-1',
      status: undefined,
      eventId: 'dedup-1',
    });
    const steps = (events.updateOne as jest.Mock).mock.calls
      .map((call) => call[1]?.$addToSet?.completedSteps)
      .filter(Boolean);
    expect(steps).toEqual(['ledger', 'finance', 'notification', 'email', 'webhook']);
  });

  it.each([
    [null, 'Evento order.created sem entradas de estoque.'],
    [[{ productId: 'p1', productName: 'Rosas', quantity: '1', resultingStock: 4 }],
      'Entrada de estoque inválida na outbox.'],
  ])('order.created inválido falha antes do ledger', async (saleEntries, message) => {
    const { service, events, stock, notifications } = build({
      type: 'order.created',
      payload: saleEntries === null ? {} : { saleEntries },
    });

    await service.processEventNow('event-1');

    expect(stock.recordSales).not.toHaveBeenCalled();
    expect(notifications.orderCreated).not.toHaveBeenCalled();
    expect(events.updateOne).toHaveBeenLastCalledWith(
      { _id: 'event-1', state: 'processing' },
      { $set: expect.objectContaining({ state: 'failed', lastError: message }) },
    );
  });

  it('order.placed entrega somente o payload versionado sem efeitos de pedido', async () => {
    const payload = {
      eventVersion: 1, snapshotVersion: 'order-snapshot/v1',
      items: [{ productId: 'p1', variantId: 'var_1' }],
    };
    const { service, integrations, orders, stock, notifications, finance } = build({
      type: 'order.placed', payload,
    });

    await service.processEventNow('event-1');

    expect(integrations.deliver).toHaveBeenCalledWith('order.placed', payload, 'dedup-1');
    expect(orders.findById).not.toHaveBeenCalled();
    expect(stock.recordSales).not.toHaveBeenCalled();
    expect(notifications.orderCreated).not.toHaveBeenCalled();
    expect(finance.ensureOrderReceivable).not.toHaveBeenCalled();
  });

  it('order.state-transitioned não repete efeitos do evento legado', async () => {
    const payload = {
      eventVersion: 1,
      orderId: 'order-1',
      fromState: 'pendente',
      toState: 'confirmado',
      actor: { type: 'system', id: '', role: '' },
      reason: '',
      correlationId: 'command-1',
      idempotencyKey: 'command-1',
    };
    const { service, integrations, orders, stock, notifications, finance } =
      build({ type: 'order.state-transitioned', payload });

    await service.processEventNow('event-1');

    expect(integrations.deliver).toHaveBeenCalledWith(
      'order.state-transitioned',
      payload,
      'dedup-1',
    );
    expect(orders.findById).not.toHaveBeenCalled();
    expect(stock.recordSales).not.toHaveBeenCalled();
    expect(notifications.orderStatusChanged).not.toHaveBeenCalled();
    expect(finance.ensureOrderReceivable).not.toHaveBeenCalled();
  });

  it.each([
    'payment.intent.created' as const,
    'payment.paid' as const,
    'payment.confirmed-manually' as const,
    'payment.reconciliation-required' as const,
    'refund.completed' as const,
    'inventory.balance.changed' as const,
    'inventory.reconciliation.completed' as const,
    'inventory.discrepancy.detected' as const,
    'inventory.reservation.created' as const,
    'inventory.reservation.committed' as const,
    'inventory.lot.consumed' as const,
    'inventory.allocation.failed' as const,
    'delivery.slot.reserved' as const,
    'delivery.blackout.created' as const,
    'delivery.promise.quoted' as const,
    'delivery.promise.accepted' as const,
    'availability.quote.failed' as const,
    'checkout.completed' as const,
    'checkout.failed' as const,
    'fulfillment.created' as const,
    'fulfillment.delivered' as const,
    'assembly.planned' as const,
    'assembly.ready' as const,
    'material.consumed' as const,
    'waste.recorded' as const,
    'substitution.proposed' as const,
    'substitution.applied' as const,
    'custom-quote.published' as const,
    'custom-quote.converted' as const,
  ])('%s entrega o contrato externo sem tocar no pedido', async (type) => {
    const payload = { intentId: 'intent-1', orderId: 'order-1', amount: 10_000 };
    const { service, integrations, orders, stock, notifications, finance } =
      build({ type, payload });

    await service.processEventNow('event-1');

    expect(integrations.deliver).toHaveBeenCalledWith(type, payload, 'dedup-1');
    expect(orders.findById).not.toHaveBeenCalled();
    expect(stock.recordSales).not.toHaveBeenCalled();
    expect(notifications.orderStatusChanged).not.toHaveBeenCalled();
    expect(finance.ensureOrderReceivable).not.toHaveBeenCalled();
  });
});
