import { Types } from 'mongoose';
import type { ConfigService } from '@nestjs/config';
import { NotificationDeliveryService } from './notification-delivery.service';
import type { NotificationsRepository } from './notifications.repository';
import type { NotificationTemplatesService } from './notification-templates.service';
import type { DeliveryLogRepository } from './delivery-log.repository';
import type { MailService } from '../mail/mail.service';
import type { OutboxRepository } from '../outbox/outbox.repository';
import type { TenantsService } from '../tenants/tenants.service';
import type { NotificationDocument } from './schemas/notification.schema';

const ORDER_ID = new Types.ObjectId();

function notification(
  overrides: Partial<NotificationDocument> = {},
): NotificationDocument {
  return {
    id: 'notification-1',
    eventType: 'order.created',
    aggregateId: ORDER_ID,
    channel: 'email',
    templateKey: 'orderConfirmation',
    templateVersion: 3,
    subject: 'Pedido recebido — Flora',
    recipientMasked: 'an***@example.com',
    state: 'pending',
    attempts: 1,
    context: {},
    ...overrides,
  } as unknown as NotificationDocument;
}

function build() {
  const recipient = {
    customerName: 'Ana',
    customerEmail: 'ana@example.com',
    total: 15000,
    status: 'pendente',
    accessToken: 'access',
    items: [{ name: 'Rosas', quantity: 1, unitPrice: 15000 }],
  };
  const repo = {
    ensure: jest
      .fn()
      .mockResolvedValue({ notification: notification(), created: true }),
    claim: jest.fn().mockResolvedValue(notification()),
    dueIds: jest.fn().mockResolvedValue([]),
    markDelivered: jest.fn().mockResolvedValue(undefined),
    markFailed: jest.fn().mockResolvedValue(undefined),
    recipientOf: jest.fn().mockResolvedValue(recipient),
    list: jest.fn(),
    findById: jest.fn(),
  } as unknown as NotificationsRepository;
  const templates = {
    activeFor: jest
      .fn()
      .mockResolvedValue({ version: 4, subject: 'Assunto {{storeName}}', body: 'Olá, {{customerName}}.' }),
    version: jest
      .fn()
      .mockResolvedValue({ version: 3, subject: 'Assunto v3', body: 'Texto v3 para {{customerName}}.' }),
    render: jest.fn().mockImplementation(
      (template: { subject: string; body: string }, vars: Record<string, string>) => ({
        subject: template.subject.replace('{{storeName}}', vars.storeName ?? ''),
        body: template.body.replace('{{customerName}}', vars.customerName ?? ''),
      }),
    ),
  } as unknown as NotificationTemplatesService;
  const log = { record: jest.fn().mockResolvedValue(undefined) } as unknown as DeliveryLogRepository;
  const mail = {
    sendOrderConfirmation: jest.fn().mockResolvedValue(undefined),
    sendOrderStatusChanged: jest.fn().mockResolvedValue(undefined),
  } as unknown as MailService;
  const outbox = { enqueue: jest.fn().mockResolvedValue(undefined) } as unknown as OutboxRepository;
  const tenants = { listActive: jest.fn().mockResolvedValue([]) } as unknown as TenantsService;
  const config = { get: jest.fn().mockReturnValue('https://flora.test') } as unknown as ConfigService;
  const service = new NotificationDeliveryService(
    repo, templates, log, mail, outbox, tenants, config,
  );
  return { service, repo, templates, log, mail, outbox, recipient };
}

describe('NotificationDeliveryService', () => {
  it('registra a mensagem com a versão do texto e entrega', async () => {
    const { service, repo, log, mail, outbox } = build();

    await service.enqueueOrderEmail({
      eventType: 'order.created',
      orderId: String(ORDER_ID),
      eventId: 'outbox-1',
    });

    expect(repo.ensure).toHaveBeenCalledWith(
      expect.objectContaining({
        templateKey: 'orderConfirmation',
        templateVersion: 4,
        idempotencyKey: 'outbox-1:email',
        // O endereço não é copiado para a fila de mensagens.
        recipientMasked: 'an***@example.com',
      }),
    );
    expect(mail.sendOrderConfirmation).toHaveBeenCalledWith(
      'ana@example.com',
      expect.objectContaining({ subject: 'Assunto v3', intro: 'Texto v3 para Ana.' }),
      true,
    );
    expect(repo.markDelivered).toHaveBeenCalledWith('notification-1');
    expect(log.record).toHaveBeenCalledWith(
      expect.objectContaining({ targetType: 'notification', outcome: 'delivered', attempt: 1 }),
    );
    expect(outbox.enqueue).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'notification.delivered' }),
    );
  });

  it('envia o texto da versão registrada, não o texto vigente hoje', async () => {
    const { service, templates, mail } = build();

    await service.attempt('notification-1');

    expect(templates.version).toHaveBeenCalledWith('orderConfirmation', 3);
    expect(mail.sendOrderConfirmation).toHaveBeenCalledWith(
      'ana@example.com',
      expect.objectContaining({ subject: 'Assunto v3' }),
      true,
    );
  });

  it('pedido sem e-mail não vira mensagem', async () => {
    const { service, repo } = build();
    (repo.recipientOf as jest.Mock).mockResolvedValue(null);

    const result = await service.enqueueOrderEmail({
      eventType: 'order.created',
      orderId: String(ORDER_ID),
      eventId: 'outbox-1',
    });

    expect(result).toBeNull();
    expect(repo.ensure).not.toHaveBeenCalled();
  });

  it('sem lease não envia: outra réplica já levou a mensagem', async () => {
    const { service, repo, mail } = build();
    (repo.claim as jest.Mock).mockResolvedValue(null);

    await service.attempt('notification-1');

    expect(mail.sendOrderConfirmation).not.toHaveBeenCalled();
    expect(repo.markDelivered).not.toHaveBeenCalled();
  });

  it('falha reagenda com backoff e não vaza e-mail nem token no motivo', async () => {
    const { service, repo, mail, log, outbox } = build();
    (mail.sendOrderConfirmation as jest.Mock).mockRejectedValue(
      new Error('SMTP recusou ana@example.com com Bearer abc123'),
    );

    await service.attempt('notification-1');

    const [, state, message, nextAttemptAt] = (repo.markFailed as jest.Mock).mock.calls[0];
    expect(state).toBe('failed');
    expect(message).not.toContain('ana@example.com');
    expect(message).not.toContain('abc123');
    expect(nextAttemptAt.getTime()).toBeGreaterThan(Date.now());
    expect(log.record).toHaveBeenCalledWith(
      expect.objectContaining({ outcome: 'failed' }),
    );
    // Ainda há tentativas: nada de alarme ainda.
    expect(outbox.enqueue).not.toHaveBeenCalled();
  });

  it('depois da última tentativa vai para a DLQ e avisa', async () => {
    const { service, repo, mail, outbox } = build();
    (repo.claim as jest.Mock).mockResolvedValue(notification({ attempts: 5 }));
    (mail.sendOrderConfirmation as jest.Mock).mockRejectedValue(new Error('SMTP fora do ar'));

    await service.attempt('notification-1');

    expect((repo.markFailed as jest.Mock).mock.calls[0][1]).toBe('dead');
    expect(outbox.enqueue).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'notification.failed',
        payload: expect.objectContaining({ error: 'SMTP fora do ar' }),
      }),
    );
  });

  it('aviso de status usa o status congelado no registro', async () => {
    const { service, repo, mail } = build();
    (repo.claim as jest.Mock).mockResolvedValue(
      notification({
        eventType: 'order.status_changed',
        templateKey: 'deliveryUpdate',
        context: { status: 'em_entrega' },
      }),
    );

    await service.attempt('notification-1');

    expect(mail.sendOrderStatusChanged).toHaveBeenCalledWith(
      'ana@example.com',
      expect.objectContaining({ status: 'em_entrega', statusLabel: 'Em entrega' }),
      true,
    );
  });

  it('falha ao publicar o resultado não desfaz a entrega', async () => {
    const { service, repo, outbox } = build();
    (outbox.enqueue as jest.Mock).mockRejectedValue(new Error('outbox indisponível'));

    await expect(service.attempt('notification-1')).resolves.toBeUndefined();

    expect(repo.markDelivered).toHaveBeenCalledWith('notification-1');
  });
});
