import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';
import { baseToJSON } from 'src/common/schema.helpers';

export type SettingsDocument = HydratedDocument<Settings>;

export const PAYMENT_GATEWAYS = ['none', 'mercadopago'] as const;
export type PaymentGateway = (typeof PAYMENT_GATEWAYS)[number];

/** Configurações globais da loja — singleton (sempre 1 documento). */
@Schema({ collection: 'settings', timestamps: true, toJSON: baseToJSON })
export class Settings {
  @Prop({ required: true, min: 0, default: 590 })
  giftCardPrice: number;

  /** Taxa de entrega em centavos. 0 = frete grátis. */
  @Prop({ required: true, min: 0, default: 0 })
  deliveryFee: number;

  /** Email(s) dos admins para alertas de estoque (separados por vírgula). */
  @Prop({ default: '' })
  alertEmails: string;

  /** Gateway de pagamento ativo. 'none' = fluxo WhatsApp manual. */
  @Prop({ enum: PAYMENT_GATEWAYS, default: 'none' })
  paymentGateway: PaymentGateway;

  /** Access Token do Mercado Pago — nunca exposto em endpoints públicos. */
  @Prop({ default: '' })
  mercadoPagoAccessToken: string;

  /** Número WhatsApp da loja em formato internacional (ex: 5511999999999). */
  @Prop({ default: '' })
  whatsappNumber: string;

  /** Hora limite para aceitar entrega no mesmo dia (0–23). Padrão 16h. */
  @Prop({ min: 0, max: 23, default: 16 })
  deliveryTimeCutoffHour: number;
}

export const SettingsSchema = SchemaFactory.createForClass(Settings);
