import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Schema as MongooseSchema, Types } from 'mongoose';
import { baseToJSON } from 'src/common/schema.helpers';
import { tenantScoped } from 'src/common/tenant-scope.plugin';

export const CHANNELS = ['whatsapp'] as const;
export type Channel = (typeof CHANNELS)[number];

/** `handed_off` = um humano assumiu; o robô não responde mais sozinho. */
export const CONVERSATION_STATES = ['open', 'handed_off'] as const;
export type ConversationState = (typeof CONVERSATION_STATES)[number];

export const CONSENT_STATES = ['unknown', 'granted', 'denied'] as const;
export type ConsentState = (typeof CONSENT_STATES)[number];

export type ConversationRefDocument = HydratedDocument<ConversationRef>;

/**
 * Referência de conversa (D-021).
 *
 * O core **não guarda mensagem**: guarda que existe uma conversa, de quem,
 * por qual número da loja, se há consentimento e se um humano assumiu. O
 * conteúdo fica no serviço do canal, com a retenção dele. Aqui mora só o que
 * o negócio precisa saber para decidir se pode falar com aquela pessoa.
 */
@Schema({
  collection: 'conversationrefs',
  timestamps: true,
  toJSON: baseToJSON,
})
export class ConversationRef {
  @Prop({ required: true, enum: CHANNELS, default: 'whatsapp' })
  channel: Channel;

  /** Identidade do contato no canal (o `waId`). Nunca é logada. */
  @Prop({ required: true })
  externalId: string;

  /** Número da loja que atendeu — a chave de roteamento da Meta. */
  @Prop({ required: true })
  phoneNumberId: string;

  /** Id da conversa no serviço do canal, para correlacionar suporte. */
  @Prop({ type: String, default: null })
  externalConversationId: string | null;

  @Prop({ required: true, enum: CONVERSATION_STATES, default: 'open' })
  state: ConversationState;

  @Prop({ required: true, enum: CONSENT_STATES, default: 'unknown' })
  consent: ConsentState;

  @Prop({ type: Date, default: null })
  consentAt: Date | null;

  @Prop({ type: String, default: '', maxlength: 120 })
  consentSource: string;

  @Prop({ type: Date, default: Date.now })
  startedAt: Date;

  @Prop({ type: Date, default: null })
  lastInboundAt: Date | null;

  @Prop({ type: Date, default: null })
  handedOffAt: Date | null;

  @Prop({ type: String, default: '', maxlength: 200 })
  handoffReason: string;

  /** Cliente do core, quando o contato já foi identificado. */
  @Prop({ type: MongooseSchema.Types.ObjectId, default: null })
  customerId: Types.ObjectId | null;

  /** Último pedido criado a partir desta conversa. Só referência. */
  @Prop({ type: MongooseSchema.Types.ObjectId, default: null })
  lastOrderId: Types.ObjectId | null;
}

export const ConversationRefSchema =
  SchemaFactory.createForClass(ConversationRef);
tenantScoped(ConversationRefSchema);

// Uma referência por contato e canal: a conversa reabre, não se multiplica.
ConversationRefSchema.index(
  { tenantId: 1, channel: 1, externalId: 1 },
  { unique: true },
);
ConversationRefSchema.index({ tenantId: 1, state: 1, updatedAt: -1 });
