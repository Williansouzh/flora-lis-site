import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { Types } from 'mongoose';
import { OutboxRepository } from '../outbox/outbox.repository';
import { WhatsappRepository } from './whatsapp.repository';
import {
  ConversationRefDocument,
  ConversationState,
} from './schemas/conversation-ref.schema';
import {
  ConsentDto,
  HandoffDto,
  StartConversationDto,
} from './dto/whatsapp.dto';

/**
 * Referências de conversa do canal (D-021).
 *
 * O core registra que existe uma conversa, com quem e em que mãos ela está —
 * nunca o conteúdo. É o suficiente para o negócio: saber se pode falar com
 * aquela pessoa (consentimento) e se um humano assumiu (handoff).
 */
@Injectable()
export class ConversationsService {
  private readonly logger = new Logger(ConversationsService.name);

  constructor(
    private readonly repo: WhatsappRepository,
    private readonly outbox: OutboxRepository,
  ) {}

  list(filter: { state?: ConversationState; limit: number }) {
    return this.repo.listConversations(filter);
  }

  async find(id: string): Promise<ConversationRefDocument> {
    const conversation = await this.repo.findConversation(id);
    if (!conversation) throw new NotFoundException('Conversa não encontrada.');
    return conversation;
  }

  /** Abre (ou reabre a contagem de) a conversa daquele contato. */
  async start(dto: StartConversationDto): Promise<ConversationRefDocument> {
    const { conversation, created } = await this.repo.upsertConversation({
      externalId: dto.externalId,
      phoneNumberId: dto.phoneNumberId,
      externalConversationId: dto.externalConversationId ?? null,
    });

    if (dto.customerId) {
      const customerId = new Types.ObjectId(dto.customerId);
      await this.repo.linkIdentity(dto.externalId, customerId);
      if (String(conversation.customerId ?? '') !== dto.customerId) {
        conversation.customerId = customerId;
        await this.repo.saveConversation(conversation);
      }
    }

    if (created) {
      await this.publish('conversation.started', conversation);
    }
    return conversation;
  }

  /**
   * Passa a conversa para um humano — ou devolve ao robô.
   *
   * Devolver é explícito de propósito: enquanto um atendente estiver na
   * conversa, uma nova mensagem do cliente **não** retoma o automático.
   */
  async handoff(
    id: string,
    dto: HandoffDto,
  ): Promise<ConversationRefDocument> {
    const conversation = await this.find(id);
    const toHuman = dto.to === 'human';
    conversation.state = toHuman ? 'handed_off' : 'open';
    conversation.handedOffAt = toHuman ? new Date() : null;
    conversation.handoffReason = toHuman ? (dto.reason ?? '').slice(0, 200) : '';
    await this.repo.saveConversation(conversation);
    if (toHuman) {
      await this.publish('conversation.handed-off', conversation, {
        reason: conversation.handoffReason,
      });
    }
    return conversation;
  }

  /** Registra o opt-in (ou a recusa) do contato — base para notificar. */
  async consent(id: string, dto: ConsentDto): Promise<ConversationRefDocument> {
    const conversation = await this.find(id);
    conversation.consent = dto.granted ? 'granted' : 'denied';
    conversation.consentAt = new Date();
    conversation.consentSource = (dto.source ?? '').slice(0, 120);
    return this.repo.saveConversation(conversation);
  }

  /** Liga o pedido criado pelo canal à conversa. Só referência. */
  async linkOrder(id: string, orderId: string): Promise<ConversationRefDocument> {
    const conversation = await this.find(id);
    conversation.lastOrderId = new Types.ObjectId(orderId);
    return this.repo.saveConversation(conversation);
  }

  identity(externalId: string) {
    return this.repo.findIdentity(externalId);
  }

  private async publish(
    type: 'conversation.started' | 'conversation.handed-off',
    conversation: ConversationRefDocument,
    extra: Record<string, unknown> = {},
  ): Promise<void> {
    try {
      await this.outbox.enqueue({
        type,
        aggregateId: conversation.id,
        deduplicationKey: `${type}:${conversation.id}:${conversation.handedOffAt?.getTime() ?? 'start'}`,
        payload: {
          conversationId: conversation.id,
          channel: conversation.channel,
          phoneNumberId: conversation.phoneNumberId,
          // O contato NÃO entra no payload: o evento pode sair para webhook.
          state: conversation.state,
          consent: conversation.consent,
          ...extra,
        },
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'erro desconhecido';
      this.logger.warn(`Evento ${type} não publicado: ${message}`);
    }
  }
}
