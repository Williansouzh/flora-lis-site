import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { SKIP_TENANT_SCOPE } from 'src/common/tenant-scope.plugin';
import {
  ChannelIdentity,
  ChannelIdentityDocument,
} from './schemas/channel-identity.schema';
import {
  ConversationRef,
  ConversationRefDocument,
  ConversationState,
} from './schemas/conversation-ref.schema';
import {
  WhatsappConfig,
  WhatsappConfigDocument,
} from './schemas/whatsapp-config.schema';

@Injectable()
export class WhatsappRepository {
  constructor(
    @InjectModel(WhatsappConfig.name)
    private readonly configs: Model<WhatsappConfigDocument>,
    @InjectModel(ConversationRef.name)
    private readonly conversations: Model<ConversationRefDocument>,
    @InjectModel(ChannelIdentity.name)
    private readonly identities: Model<ChannelIdentityDocument>,
  ) {}

  config(): Promise<WhatsappConfigDocument | null> {
    return this.configs.findOne().exec();
  }

  newConfig(): WhatsappConfigDocument {
    return new this.configs();
  }

  /**
   * Resolve a loja pelo número da Meta.
   *
   * É a **única** leitura fora do escopo de tenant deste módulo, e precisa
   * ser: a mensagem chega antes de sabermos de quem ela é. O índice único de
   * `phoneNumberId` garante que a resposta seja uma loja só.
   */
  findByPhoneNumberId(
    phoneNumberId: string,
  ): Promise<WhatsappConfigDocument | null> {
    return this.configs
      .findOne({ phoneNumberId, active: true })
      .setOptions({ [SKIP_TENANT_SCOPE]: true })
      .exec();
  }

  findConversation(id: string): Promise<ConversationRefDocument | null> {
    return this.conversations.findById(id).exec();
  }

  findConversationByExternalId(
    externalId: string,
  ): Promise<ConversationRefDocument | null> {
    return this.conversations.findOne({ channel: 'whatsapp', externalId }).exec();
  }

  listConversations(filter: { state?: ConversationState; limit: number }) {
    return this.conversations
      .find(filter.state ? { state: filter.state } : {})
      .sort({ updatedAt: -1 })
      .limit(filter.limit)
      .exec();
  }

  /** Abre a referência ou apenas registra a nova entrada do contato. */
  async upsertConversation(input: {
    externalId: string;
    phoneNumberId: string;
    externalConversationId?: string | null;
  }): Promise<{ conversation: ConversationRefDocument; created: boolean }> {
    const existing = await this.findConversationByExternalId(input.externalId);
    if (existing) {
      existing.lastInboundAt = new Date();
      existing.phoneNumberId = input.phoneNumberId;
      if (input.externalConversationId) {
        existing.externalConversationId = input.externalConversationId;
      }
      await existing.save();
      return { conversation: existing, created: false };
    }
    try {
      const [created] = await this.conversations.create([
        {
          channel: 'whatsapp',
          externalId: input.externalId,
          phoneNumberId: input.phoneNumberId,
          externalConversationId: input.externalConversationId ?? null,
          lastInboundAt: new Date(),
        },
      ]);
      return { conversation: created, created: true };
    } catch (err) {
      if ((err as { code?: number }).code !== 11000) throw err;
      const raced = await this.findConversationByExternalId(input.externalId);
      if (!raced) throw err;
      return { conversation: raced, created: false };
    }
  }

  saveConversation(
    conversation: ConversationRefDocument,
  ): Promise<ConversationRefDocument> {
    return conversation.save();
  }

  /** Vincula o número a um cliente do core; repetir não duplica. */
  async linkIdentity(
    externalId: string,
    customerId: Types.ObjectId,
  ): Promise<ChannelIdentityDocument | null> {
    return this.identities
      .findOneAndUpdate(
        { channel: 'whatsapp', externalId },
        { $set: { customerId }, $setOnInsert: { linkedAt: new Date() } },
        { new: true, upsert: true },
      )
      .exec();
  }

  findIdentity(externalId: string): Promise<ChannelIdentityDocument | null> {
    return this.identities.findOne({ channel: 'whatsapp', externalId }).exec();
  }
}
