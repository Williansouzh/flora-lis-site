import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';
import { baseToJSON } from 'src/common/schema.helpers';
import { tenantScoped } from 'src/common/tenant-scope.plugin';

/** Mensagens iniciadas pela loja exigem template aprovado pela Meta. */
export const WHATSAPP_TEMPLATE_KEYS = [
  'orderConfirmed',
  'paymentApproved',
  'outForDelivery',
  'delivered',
] as const;
export type WhatsappTemplateKey = (typeof WHATSAPP_TEMPLATE_KEYS)[number];

@Schema({ _id: false })
export class WhatsappTemplateRef {
  @Prop({ required: true, enum: WHATSAPP_TEMPLATE_KEYS })
  key: WhatsappTemplateKey;

  /** Nome do template aprovado na Meta (não o texto — ele mora lá). */
  @Prop({ required: true, maxlength: 120 })
  name: string;
}
const WhatsappTemplateRefSchema =
  SchemaFactory.createForClass(WhatsappTemplateRef);

export type WhatsappConfigDocument = HydratedDocument<WhatsappConfig>;

/**
 * Configuração do canal WhatsApp da loja.
 *
 * O core é a fonte da verdade da credencial (D-021): o serviço de conversa não
 * guarda token de loja nenhuma — ele resolve pelo `phoneNumberId` e recebe o
 * token decifrado, no mesmo cofre em que mora o token do gateway.
 */
@Schema({ collection: 'whatsappconfigs', timestamps: true, toJSON: baseToJSON })
export class WhatsappConfig {
  @Prop({ default: '', maxlength: 60 })
  wabaId: string;

  /**
   * Chave de roteamento: é o número que identifica a loja na Meta. Fica
   * `null` (e não vazio) enquanto a loja não configurou, para que o índice
   * único de número ignore quem ainda não entrou no canal.
   */
  @Prop({ type: String, default: null, maxlength: 60 })
  phoneNumberId: string | null;

  /** Número como o cliente o vê. Só apresentação. */
  @Prop({ default: '', maxlength: 30 })
  displayNumber: string;

  @Prop({ default: '' })
  accessTokenEncrypted: string;

  @Prop({ type: [WhatsappTemplateRefSchema], default: [] })
  templates: WhatsappTemplateRef[];

  /** Opt-in da loja. Desligado é o estado inicial de todas. */
  @Prop({ required: true, default: false })
  active: boolean;
}

export const WhatsappConfigSchema = SchemaFactory.createForClass(WhatsappConfig);
tenantScoped(WhatsappConfigSchema, { indexTenantId: false });

WhatsappConfigSchema.index({ tenantId: 1 }, { unique: true });
// Um número atende UMA loja: sem isso, a mensagem de um cliente poderia ser
// atribuída à loja errada, que é o pior erro possível num canal de venda.
WhatsappConfigSchema.index(
  { phoneNumberId: 1 },
  {
    unique: true,
    partialFilterExpression: { phoneNumberId: { $type: 'string' } },
  },
);
