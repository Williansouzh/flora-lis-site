import { createHmac } from 'node:crypto';
import { WebhookDispatcherService } from './webhook-dispatcher.service';
import type { WebhooksRepository } from './webhooks.repository';
import type { DeliveryLogRepository } from './delivery-log.repository';
import type { SecretEncryptionService } from 'src/common/security/secret-encryption.service';
import type { OutboxRepository } from '../outbox/outbox.repository';
import type { TenantsService } from '../tenants/tenants.service';
import type { WebhookDeliveryDocument } from './schemas/webhook-delivery.schema';
import type { WebhookSubscriptionDocument } from './schemas/webhook-subscription.schema';

const SECRET = 'whsec_teste';

function subscription(
  overrides: Partial<WebhookSubscriptionDocument> = {},
): WebhookSubscriptionDocument {
  return {
    id: 'subscription-1',
    url: 'https://parceiro.example.com/hook',
    secretEncrypted: 'cofre:abc',
    events: ['order.created'],
    active: true,
    state: 'healthy',
    consecutiveFailures: 0,
    ...overrides,
  } as unknown as WebhookSubscriptionDocument;
}

function delivery(
  overrides: Partial<WebhookDeliveryDocument> = {},
): WebhookDeliveryDocument {
  return {
    id: 'delivery-1',
    subscriptionId: 'subscription-1',
    eventType: 'order.created',
    eventId: 'outbox-1',
    payload: { orderId: 'order-1' },
    state: 'pending',
    attempts: 1,
    ...overrides,
  } as unknown as WebhookDeliveryDocument;
}

function build() {
  const repo = {
    activeFor: jest.fn().mockResolvedValue([subscription()]),
    findSubscription: jest.fn().mockResolvedValue(subscription()),
    listSubscriptions: jest.fn().mockResolvedValue([subscription()]),
    upsertSubscription: jest.fn().mockResolvedValue(subscription()),
    subscriptionOutcome: jest.fn().mockResolvedValue(undefined),
    markFailing: jest.fn().mockResolvedValue(undefined),
    ensureDelivery: jest
      .fn()
      .mockResolvedValue({ delivery: delivery(), created: true }),
    claimDelivery: jest.fn().mockResolvedValue(delivery()),
    dueDeliveryIds: jest.fn().mockResolvedValue([]),
    markDeliveryDelivered: jest.fn().mockResolvedValue(undefined),
    markDeliveryFailed: jest.fn().mockResolvedValue(undefined),
    listDeliveries: jest.fn(),
    findDelivery: jest.fn(),
  } as unknown as WebhooksRepository;
  const log = { record: jest.fn().mockResolvedValue(undefined) } as unknown as DeliveryLogRepository;
  const encryption = {
    decrypt: jest.fn().mockReturnValue({ plaintext: SECRET }),
  } as unknown as SecretEncryptionService;
  const outbox = { enqueue: jest.fn().mockResolvedValue(undefined) } as unknown as OutboxRepository;
  const tenants = { listActive: jest.fn().mockResolvedValue([]) } as unknown as TenantsService;
  const service = new WebhookDispatcherService(repo, log, encryption, outbox, tenants);
  return { service, repo, log, outbox };
}

function mockFetch(response: Partial<Response> & { ok: boolean; status: number }) {
  const fetchMock = jest.fn().mockResolvedValue({
    text: () => Promise.resolve(''),
    ...response,
  });
  global.fetch = fetchMock as unknown as typeof fetch;
  return fetchMock;
}

describe('WebhookDispatcherService', () => {
  afterEach(() => jest.restoreAllMocks());

  it('entrega assinando o corpo com o segredo da assinatura', async () => {
    const { service, repo, log } = build();
    const fetchMock = mockFetch({ ok: true, status: 200 });

    await service.enqueue('order.created', { orderId: 'order-1' }, 'outbox-1');

    expect(repo.ensureDelivery).toHaveBeenCalledWith(
      expect.objectContaining({ eventId: 'outbox-1', eventType: 'order.created' }),
    );
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('https://parceiro.example.com/hook');
    const headers = init.headers as Record<string, string>;
    const expected = createHmac('sha256', SECRET)
      .update(init.body as string)
      .digest('hex');
    expect(headers['x-flora-signature']).toBe(`sha256=${expected}`);
    expect(headers['x-flora-delivery']).toBe('delivery-1');
    expect(JSON.parse(init.body as string)).toMatchObject({
      event: 'order.created',
      data: { orderId: 'order-1' },
    });
    expect(repo.markDeliveryDelivered).toHaveBeenCalledWith('delivery-1', 200);
    expect(repo.subscriptionOutcome).toHaveBeenCalledWith('subscription-1', { ok: true });
    expect(log.record).toHaveBeenCalledWith(
      expect.objectContaining({ targetType: 'webhook', outcome: 'delivered', statusCode: 200 }),
    );
  });

  it('não propaga o resultado de uma entrega: isso não teria fim', async () => {
    const { service, repo } = build();
    const fetchMock = mockFetch({ ok: true, status: 200 });

    await service.enqueue('webhook.dead-lettered', {}, 'outbox-9');

    expect(repo.activeFor).not.toHaveBeenCalled();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('resposta de erro reagenda e guarda o status do parceiro', async () => {
    const { service, repo, log, outbox } = build();
    mockFetch({ ok: false, status: 503, text: () => Promise.resolve('indisponível') });

    await service.attempt('delivery-1');

    const [, state, message, nextAttemptAt, statusCode] = (
      repo.markDeliveryFailed as jest.Mock
    ).mock.calls[0];
    expect(state).toBe('failed');
    expect(message).toContain('HTTP 503');
    expect(statusCode).toBe(503);
    expect(nextAttemptAt.getTime()).toBeGreaterThan(Date.now());
    expect(log.record).toHaveBeenCalledWith(
      expect.objectContaining({ outcome: 'failed', statusCode: 503 }),
    );
    expect(outbox.enqueue).not.toHaveBeenCalled();
  });

  it('endpoint que falha seguidas vezes é marcado como instável', async () => {
    const { service, repo } = build();
    (repo.findSubscription as jest.Mock).mockResolvedValue(
      subscription({ consecutiveFailures: 2 }),
    );
    mockFetch({ ok: false, status: 500 });

    await service.attempt('delivery-1');

    expect(repo.markFailing).toHaveBeenCalledWith('subscription-1');
  });

  it('última tentativa vai para a DLQ e publica o alarme', async () => {
    const { service, repo, outbox } = build();
    (repo.claimDelivery as jest.Mock).mockResolvedValue(delivery({ attempts: 6 }));
    mockFetch({ ok: false, status: 500 });

    await service.attempt('delivery-1');

    expect((repo.markDeliveryFailed as jest.Mock).mock.calls[0][1]).toBe('dead');
    expect(outbox.enqueue).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'webhook.dead-lettered',
        payload: expect.objectContaining({ deliveryId: 'delivery-1', attempts: 6 }),
      }),
    );
  });

  it('sem lease não entrega: outra réplica já levou', async () => {
    const { service, repo } = build();
    (repo.claimDelivery as jest.Mock).mockResolvedValue(null);
    const fetchMock = mockFetch({ ok: true, status: 200 });

    await service.attempt('delivery-1');

    expect(fetchMock).not.toHaveBeenCalled();
    expect(repo.markDeliveryDelivered).not.toHaveBeenCalled();
  });

  it('assinatura desativada encerra a entrega em vez de tentar para sempre', async () => {
    const { service, repo } = build();
    (repo.findSubscription as jest.Mock).mockResolvedValue(subscription({ active: false }));
    const fetchMock = mockFetch({ ok: true, status: 200 });

    await service.attempt('delivery-1');

    expect(fetchMock).not.toHaveBeenCalled();
    expect((repo.markDeliveryFailed as jest.Mock).mock.calls[0][1]).toBe('dead');
  });

  it('endereço privado é recusado antes de qualquer requisição', async () => {
    const { service, repo } = build();
    (repo.findSubscription as jest.Mock).mockResolvedValue(
      subscription({ url: 'https://169.254.169.254/latest' }),
    );
    const fetchMock = mockFetch({ ok: true, status: 200 });

    await service.attempt('delivery-1');

    expect(fetchMock).not.toHaveBeenCalled();
    expect((repo.markDeliveryFailed as jest.Mock).mock.calls[0][2]).toMatch(/privado/i);
  });

  it('o segredo nunca aparece no motivo registrado', async () => {
    const { service, repo } = build();
    mockFetch({ ok: false, status: 401, text: () => Promise.resolve(`assinatura ${SECRET} inválida`) });

    await service.attempt('delivery-1');

    expect((repo.markDeliveryFailed as jest.Mock).mock.calls[0][2]).not.toContain(SECRET);
  });
});
