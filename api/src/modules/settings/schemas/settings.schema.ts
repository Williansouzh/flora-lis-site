import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';
import { baseToJSON } from 'src/common/schema.helpers';
import { tenantScoped } from 'src/common/tenant-scope.plugin';

export type SettingsDocument = HydratedDocument<Settings>;

export const PAYMENT_GATEWAYS = ['none', 'mercadopago'] as const;
export type PaymentGateway = (typeof PAYMENT_GATEWAYS)[number];

/**
 * Identidade visual da loja. Cores em hex — o storefront as injeta como CSS
 * variables sobre o design system. Defaults = paleta original Flora & Lis.
 */
@Schema({ _id: false })
export class StoreTheme {
  /** Cor principal (botões, títulos). Default: vinho. */
  @Prop({ default: '#7a2e3d' })
  primaryColor: string;

  /** Cor de destaque (detalhes, hover). Default: dourado. */
  @Prop({ default: '#c9974d' })
  accentColor: string;

  /** Cor de fundo do site. Default: creme. */
  @Prop({ default: '#fbf6f2' })
  backgroundColor: string;

  /** URL do logo (upload). Vazio = usa o nome da loja em texto. */
  @Prop({ default: '' })
  logoUrl: string;

  /** Frase curta exibida sob o nome no rodapé/cabeçalho. */
  @Prop({ default: '' })
  tagline: string;

  /** Título do banner principal da home. Vazio = padrão do template. */
  @Prop({ default: '' })
  heroTitle: string;

  @Prop({ default: '' })
  heroSubtitle: string;

  /** Imagem de fundo do banner principal (upload). */
  @Prop({ default: '' })
  heroImage: string;

  @Prop({ default: '' })
  instagramUrl: string;

  @Prop({ default: '' })
  facebookUrl: string;
}
const StoreThemeSchema = SchemaFactory.createForClass(StoreTheme);

/** Seções da home que a loja pode ligar/desligar e reordenar. */
export const HOME_SECTION_KEYS = [
  'hero',
  'collections',
  'featured',
  'stories',
  'events',
  'testimonials',
] as const;
export type HomeSectionKey = (typeof HOME_SECTION_KEYS)[number];

@Schema({ _id: false })
export class HomeSection {
  @Prop({ required: true, enum: HOME_SECTION_KEYS })
  key: HomeSectionKey;

  @Prop({ required: true, default: true })
  enabled: boolean;
}
const HomeSectionSchema = SchemaFactory.createForClass(HomeSection);

export const DEFAULT_HOME_SECTIONS: HomeSection[] = HOME_SECTION_KEYS.map(
  (key) => ({ key, enabled: true }),
);

/** Configurações da loja — singleton POR TENANT (1 documento por loja). */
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

  /** Identidade visual da loja (cores, logo, hero). */
  @Prop({ type: StoreThemeSchema, default: () => ({}) })
  theme: StoreTheme;

  /** Ordem e visibilidade das seções da home. */
  @Prop({ type: [HomeSectionSchema], default: () => DEFAULT_HOME_SECTIONS })
  homeSections: HomeSection[];
}

export const SettingsSchema = SchemaFactory.createForClass(Settings);
tenantScoped(SettingsSchema);

// Garante o singleton por loja mesmo sob corrida de upserts.
SettingsSchema.index({ tenantId: 1 }, { unique: true });
