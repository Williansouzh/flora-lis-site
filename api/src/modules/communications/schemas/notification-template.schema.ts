import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';
import { baseToJSON } from 'src/common/schema.helpers';
import { tenantScoped } from 'src/common/tenant-scope.plugin';
import {
  MESSAGE_TEMPLATE_KEYS,
  type MessageTemplateKey,
} from '../../settings/schemas/settings.schema';

export type NotificationTemplateKey = MessageTemplateKey;
export const NOTIFICATION_TEMPLATE_KEYS = MESSAGE_TEMPLATE_KEYS;

/** Origem do texto: padrão da plataforma ou escrito pela loja. */
export const TEMPLATE_SOURCES = ['default', 'store'] as const;
export type TemplateSource = (typeof TEMPLATE_SOURCES)[number];

/**
 * Variáveis aceitas por chave. Publicar um texto com placeholder fora desta
 * lista é recusado: melhor errar na tela do que mandar "{{nomeCliente}}" para
 * o comprador.
 */
export const TEMPLATE_PLACEHOLDERS: Record<
  NotificationTemplateKey,
  readonly string[]
> = {
  orderConfirmation: ['storeName', 'customerName', 'orderId', 'total'],
  deliveryUpdate: ['storeName', 'customerName', 'orderId', 'statusLabel'],
  occasionReminder: ['storeName', 'customerName', 'occasion'],
  abandonedCart: ['storeName', 'customerName'],
};

/** Texto padrão da plataforma — vira a versão 1 de quem nunca escreveu o seu. */
export const DEFAULT_TEMPLATES: Record<
  NotificationTemplateKey,
  { subject: string; body: string }
> = {
  orderConfirmation: {
    subject: 'Pedido recebido — {{storeName}}',
    body: 'Olá, {{customerName}}. Recebemos seu pedido e em breve entraremos em contato.',
  },
  deliveryUpdate: {
    subject: 'Atualização do seu pedido — {{storeName}}',
    body: 'Olá, {{customerName}}. Seu pedido agora está: {{statusLabel}}.',
  },
  occasionReminder: {
    subject: 'Uma data especial se aproxima — {{storeName}}',
    body: 'Olá, {{customerName}}. {{occasion}} está chegando — podemos preparar algo especial.',
  },
  abandonedCart: {
    subject: 'Seu carrinho continua aqui — {{storeName}}',
    body: 'Olá, {{customerName}}. Guardamos as flores que você separou.',
  },
};

export type NotificationTemplateDocument = HydratedDocument<NotificationTemplate>;

/**
 * Texto de comunicação versionado.
 *
 * Uma versão publicada **nunca muda**: mudar o texto cria a versão seguinte, e
 * a notificação já enviada continua apontando para o texto que o cliente de
 * fato recebeu. Sem isso, "o que foi que a gente mandou?" não tem resposta.
 */
@Schema({ collection: 'notificationtemplates', timestamps: true, toJSON: baseToJSON })
export class NotificationTemplate {
  @Prop({ required: true, enum: NOTIFICATION_TEMPLATE_KEYS })
  key: NotificationTemplateKey;

  @Prop({ required: true, min: 1 })
  version: number;

  @Prop({ required: true, maxlength: 150 })
  subject: string;

  @Prop({ required: true, maxlength: 500 })
  body: string;

  @Prop({ required: true, enum: TEMPLATE_SOURCES, default: 'default' })
  source: TemplateSource;

  @Prop({ required: true, default: true })
  active: boolean;

  @Prop({ type: String, default: null })
  publishedBy: string | null;

  @Prop({ type: Date, default: Date.now })
  publishedAt: Date;
}

export const NotificationTemplateSchema =
  SchemaFactory.createForClass(NotificationTemplate);
tenantScoped(NotificationTemplateSchema);

NotificationTemplateSchema.index(
  { tenantId: 1, key: 1, version: 1 },
  { unique: true },
);
NotificationTemplateSchema.index(
  { tenantId: 1, key: 1 },
  { unique: true, partialFilterExpression: { active: true } },
);
