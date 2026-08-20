import { NotFoundException } from '@nestjs/common';
import { Types } from 'mongoose';
import { ConversationsService } from './conversations.service';
import type { WhatsappRepository } from './whatsapp.repository';
import type { OutboxRepository } from '../outbox/outbox.repository';
import type { ConversationRefDocument } from './schemas/conversation-ref.schema';

const CUSTOMER_ID = new Types.ObjectId();

function conversation(
  overrides: Record<string, unknown> = {},
): ConversationRefDocument {
  return {
    id: 'conversation-1',
    channel: 'whatsapp',
    externalId: '5585999990000',
    phoneNumberId: '5511999999999',
    state: 'open',
    consent: 'unknown',
    consentAt: null,
    consentSource: '',
    handedOffAt: null,
    handoffReason: '',
    customerId: null,
    lastOrderId: null,
    ...overrides,
  } as unknown as ConversationRefDocument;
}

function build(overrides: { created?: boolean; existing?: ConversationRefDocument } = {}) {
  const stored = overrides.existing ?? conversation();
  const repo = {
    upsertConversation: jest
      .fn()
      .mockResolvedValue({ conversation: stored, created: overrides.created ?? true }),
    findConversation: jest.fn().mockResolvedValue(stored),
    findConversationByExternalId: jest.fn().mockResolvedValue(stored),
    listConversations: jest.fn().mockResolvedValue([stored]),
    saveConversation: jest.fn().mockImplementation((doc) => Promise.resolve(doc)),
    linkIdentity: jest.fn().mockResolvedValue(null),
    findIdentity: jest.fn().mockResolvedValue(null),
  } as unknown as WhatsappRepository;
  const outbox = {
    enqueue: jest.fn().mockResolvedValue(undefined),
  } as unknown as OutboxRepository;
  return { service: new ConversationsService(repo, outbox), repo, outbox, stored };
}

describe('ConversationsService', () => {
  it('primeira mensagem abre a referência e publica o evento', async () => {
    const { service, outbox } = build({ created: true });

    await service.start({
      externalId: '5585999990000',
      phoneNumberId: '5511999999999',
    });

    expect(outbox.enqueue).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'conversation.started' }),
    );
  });

  it('mensagem seguinte não abre outra conversa nem republica', async () => {
    const { service, outbox, repo } = build({ created: false });

    await service.start({
      externalId: '5585999990000',
      phoneNumberId: '5511999999999',
    });

    expect(repo.upsertConversation).toHaveBeenCalledTimes(1);
    expect(outbox.enqueue).not.toHaveBeenCalled();
  });

  it('o contato não entra no payload do evento', async () => {
    const { service, outbox } = build({ created: true });

    await service.start({
      externalId: '5585999990000',
      phoneNumberId: '5511999999999',
    });

    const [{ payload }] = (outbox.enqueue as jest.Mock).mock.calls[0];
    expect(JSON.stringify(payload)).not.toContain('5585999990000');
    expect(payload).toMatchObject({ conversationId: 'conversation-1' });
  });

  it('cliente identificado vira identidade do canal', async () => {
    const { service, repo, stored } = build({ created: false });

    await service.start({
      externalId: '5585999990000',
      phoneNumberId: '5511999999999',
      customerId: String(CUSTOMER_ID),
    });

    expect(repo.linkIdentity).toHaveBeenCalledWith(
      '5585999990000',
      expect.any(Types.ObjectId),
    );
    expect(String(stored.customerId)).toBe(String(CUSTOMER_ID));
  });

  it('handoff para humano registra motivo e publica o evento', async () => {
    const { service, outbox, stored } = build();

    const result = await service.handoff('conversation-1', {
      to: 'human',
      reason: 'cliente pediu atendente',
    });

    expect(result.state).toBe('handed_off');
    expect(stored.handoffReason).toBe('cliente pediu atendente');
    expect(outbox.enqueue).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'conversation.handed-off',
        payload: expect.objectContaining({ reason: 'cliente pediu atendente' }),
      }),
    );
  });

  it('devolver ao robô limpa o handoff sem novo evento', async () => {
    const { service, outbox, stored } = build({
      existing: conversation({
        state: 'handed_off',
        handedOffAt: new Date(),
        handoffReason: 'cliente pediu atendente',
      }),
    });

    const result = await service.handoff('conversation-1', { to: 'bot' });

    expect(result.state).toBe('open');
    expect(stored.handedOffAt).toBeNull();
    expect(stored.handoffReason).toBe('');
    expect(outbox.enqueue).not.toHaveBeenCalled();
  });

  it('consentimento fica registrado com origem e data', async () => {
    const { service, stored } = build();

    await service.consent('conversation-1', {
      granted: true,
      source: 'menu do canal',
    });

    expect(stored.consent).toBe('granted');
    expect(stored.consentSource).toBe('menu do canal');
    expect(stored.consentAt).toBeInstanceOf(Date);
  });

  it('recusa também é registro, não ausência', async () => {
    const { service, stored } = build();

    await service.consent('conversation-1', { granted: false });

    expect(stored.consent).toBe('denied');
    expect(stored.consentAt).toBeInstanceOf(Date);
  });

  it('o pedido entra como referência na conversa', async () => {
    const { service, stored } = build();
    const orderId = new Types.ObjectId();

    await service.linkOrder('conversation-1', String(orderId));

    expect(String(stored.lastOrderId)).toBe(String(orderId));
  });

  it('conversa inexistente é 404', async () => {
    const { service, repo } = build();
    (repo.findConversation as jest.Mock).mockResolvedValue(null);

    await expect(
      service.handoff('sumida', { to: 'human' }),
    ).rejects.toThrow(NotFoundException);
  });

  it('falha ao publicar o evento não derruba a conversa', async () => {
    const { service, outbox } = build({ created: true });
    (outbox.enqueue as jest.Mock).mockRejectedValue(new Error('outbox fora'));

    await expect(
      service.start({
        externalId: '5585999990000',
        phoneNumberId: '5511999999999',
      }),
    ).resolves.toMatchObject({ id: 'conversation-1' });
  });
});
