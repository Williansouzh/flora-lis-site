import type { OrdersRepository } from '../orders/orders.repository';
import type { OrderDocument } from '../orders/schemas/order.schema';
import type { TenantsService } from '../tenants/tenants.service';
import { PaymentLedgerReconciliationService } from './payment-ledger-reconciliation.service';
import type { PaymentLedgerService } from './payment-ledger.service';
import type { PaymentIntentDocument } from './schemas/payment-intent.schema';

const INTENT = {
  _id: 'intent-1',
  orderId: 'order-1',
  status: 'requires_action',
} as unknown as PaymentIntentDocument;

const ORDER = {
  id: 'order-1',
  paymentRail: 'mercadopago',
  gatewayPaymentId: 'pay-1',
  paymentStatus: 'pending',
} as unknown as OrderDocument;

function build() {
  const ledger = {
    findUnsettledIntents: jest.fn().mockResolvedValue([INTENT]),
    findAwaitingManualConfirmation: jest.fn().mockResolvedValue([]),
    flagReconciliationRequired: jest.fn().mockResolvedValue(undefined),
    markInitialized: jest.fn().mockResolvedValue(undefined),
    divergence: jest.fn(),
  } as unknown as PaymentLedgerService;
  const orders = {
    findById: jest.fn().mockResolvedValue(ORDER),
  } as unknown as OrdersRepository;
  const tenants = {
    listActive: jest.fn().mockResolvedValue([
      { id: '507f1f77bcf86cd799439011', tenantId: '507f1f77bcf86cd799439011', slug: 'a', name: 'Loja A', plan: 'pro' },
    ]),
  } as unknown as TenantsService;
  const service = new PaymentLedgerReconciliationService(
    ledger,
    orders,
    tenants,
  );
  return { service, ledger, orders, tenants };
}

describe('PaymentLedgerReconciliationService', () => {
  it('cura o trilho que o ledger não recebeu na saga de cobrança', async () => {
    const { service, ledger } = build();

    await service.reconcileCurrentTenant();

    expect(ledger.markInitialized).toHaveBeenCalledWith(
      'order-1',
      'mercadopago',
      'pay-1',
    );
    expect(ledger.divergence).not.toHaveBeenCalled();
  });

  it('não inventa fato: pagamento terminal sem cobrança vira divergência', async () => {
    const { service, ledger, orders } = build();
    (orders.findById as jest.Mock).mockResolvedValue({
      ...ORDER,
      paymentStatus: 'approved',
    });

    await service.reconcileCurrentTenant();

    expect(ledger.divergence).toHaveBeenCalledWith(
      expect.stringContaining('sem fato de cobrança'),
    );
  });

  it('registra intenção órfã sem pedido correspondente', async () => {
    const { service, ledger, orders } = build();
    (orders.findById as jest.Mock).mockResolvedValue(null);

    await service.reconcileCurrentTenant();

    expect(ledger.markInitialized).not.toHaveBeenCalled();
    expect(ledger.divergence).toHaveBeenCalledWith(
      expect.stringContaining('sem pedido correspondente'),
    );
  });

  it('não reabre a inicialização de uma intenção já pendente', async () => {
    const { service, ledger } = build();
    (ledger.findUnsettledIntents as jest.Mock).mockResolvedValue([
      { ...INTENT, status: 'pending' },
    ]);

    await service.reconcileCurrentTenant();

    expect(ledger.markInitialized).not.toHaveBeenCalled();
  });

  it('varre loja por loja e não sobrepõe execuções', async () => {
    const { service, ledger, tenants } = build();
    let release: () => void = () => undefined;
    (ledger.findUnsettledIntents as jest.Mock).mockImplementation(
      () => new Promise((resolve) => {
        release = () => resolve([]);
      }),
    );

    const first = service.reconcileAllTenants();
    await Promise.resolve();
    await service.reconcileAllTenants();
    release();
    await first;

    expect(tenants.listActive).toHaveBeenCalledTimes(1);
  });

  it('uma loja com erro não interrompe as demais', async () => {
    const { service, ledger, tenants } = build();
    (tenants.listActive as jest.Mock).mockResolvedValue([
      { id: '507f1f77bcf86cd799439011', tenantId: '507f1f77bcf86cd799439011', slug: 'a', name: 'Loja A', plan: 'pro' },
      { id: '507f1f77bcf86cd799439012', tenantId: '507f1f77bcf86cd799439012', slug: 'b', name: 'Loja B', plan: 'pro' },
    ]);
    (ledger.findUnsettledIntents as jest.Mock)
      .mockRejectedValueOnce(new Error('mongo fora'))
      .mockResolvedValueOnce([]);

    await expect(service.reconcileAllTenants()).resolves.toBeUndefined();
    expect(ledger.findUnsettledIntents).toHaveBeenCalledTimes(2);
  });

  it('alerta Pix da loja parado tempo demais sem confirmação', async () => {
    const { service, ledger } = build();
    const stale = { ...INTENT, _id: 'intent-2', rail: 'pix_offline' };
    (ledger.findAwaitingManualConfirmation as jest.Mock).mockResolvedValue([
      stale,
    ]);

    await service.reconcileCurrentTenant();

    const [from, to] = (ledger.findAwaitingManualConfirmation as jest.Mock).mock
      .calls[0] as [Date, Date, number];
    // Janela fechada dos dois lados: velho o bastante para o dinheiro ter
    // caído, novo o bastante para não ser carrinho abandonado.
    expect(to.getTime()).toBeGreaterThan(from.getTime());
    expect(ledger.flagReconciliationRequired).toHaveBeenCalledWith(
      stale,
      'pix_offline_awaiting_manual_confirmation',
    );
  });

  it('não alerta quando não há Pix pendente na janela', async () => {
    const { service, ledger } = build();

    await service.reconcileCurrentTenant();

    expect(ledger.flagReconciliationRequired).not.toHaveBeenCalled();
  });
});
