import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';
import { baseToJSON } from 'src/common/schema.helpers';
import { tenantScoped } from 'src/common/tenant-scope.plugin';

/** Estado derivado (nunca gravado) — o painel mostra e o storefront filtra. */
export const CAMPAIGN_STATES = ['draft', 'scheduled', 'active', 'ended'] as const;
export type CampaignState = (typeof CAMPAIGN_STATES)[number];

export interface CampaignVirtuals {
  /** Estado calculado a partir de `published` + janela de datas. */
  readonly state: CampaignState;
  /** `true` se está publicada e AGORA está dentro da janela. */
  readonly isActiveNow: boolean;
}

export type CampaignDocument = HydratedDocument<Campaign> & CampaignVirtuals;

/**
 * Campanha sazonal da loja (Dia das Mães, Namorados…). Enquanto "ativa" (ver
 * virtual `isActiveNow`), veste a home: hero, faixa de anúncio, cor de destaque
 * e uma coleção curada de produtos. `published` é a intenção do lojista; as
 * datas decidem QUANDO ela vale — assim não precisa de cron para ligar/desligar.
 */
@Schema({ collection: 'campaigns', timestamps: true, toJSON: baseToJSON })
export class Campaign {
  @Prop({ required: true, trim: true })
  name: string;

  /** Slug da landing `/campanha/{slug}` — único por loja. */
  @Prop({ required: true, lowercase: true, trim: true })
  slug: string;

  /** Intenção de publicar. Rascunho nunca veste a vitrine, mesmo na janela. */
  @Prop({ default: false, index: true })
  published: boolean;

  @Prop({ type: Date, required: true })
  startsAt: Date;

  @Prop({ type: Date, required: true })
  endsAt: Date;

  // ——— Hero da campanha (sobrepõe o hero do tema enquanto ativa) ———
  @Prop({ default: '' })
  heroTitle: string;

  @Prop({ default: '' })
  heroSubtitle: string;

  @Prop({ default: '' })
  heroImage: string;

  @Prop({ default: '' })
  ctaLabel: string;

  /** Link do botão do hero. Vazio = leva à coleção da campanha. */
  @Prop({ default: '' })
  ctaHref: string;

  /** Cor de destaque da campanha (hex). Vazio = mantém o accent do tema. */
  @Prop({ default: '' })
  accentColor: string;

  /** Texto da faixa no topo enquanto a campanha está ativa. */
  @Prop({ default: '' })
  announcementText: string;

  /** Mostra contagem regressiva até `endsAt` na faixa/hero. */
  @Prop({ default: false })
  showCountdown: boolean;

  /** Título da seção de produtos da campanha na home. */
  @Prop({ default: '' })
  collectionTitle: string;

  /** Produtos curados (ordem preservada). Guardados como string de ObjectId. */
  @Prop({ type: [String], default: [] })
  productIds: string[];

  createdAt: Date;
  updatedAt: Date;
}

export const CampaignSchema = SchemaFactory.createForClass(Campaign);
tenantScoped(CampaignSchema);

// Slug único por loja.
CampaignSchema.index({ tenantId: 1, slug: 1 }, { unique: true });

CampaignSchema.virtual('state').get(function (this: Campaign): CampaignState {
  if (!this.published) return 'draft';
  const now = Date.now();
  if (this.startsAt && now < this.startsAt.getTime()) return 'scheduled';
  if (this.endsAt && now > this.endsAt.getTime()) return 'ended';
  return 'active';
});

CampaignSchema.virtual('isActiveNow').get(function (this: Campaign): boolean {
  if (!this.published) return false;
  const now = Date.now();
  return (
    Boolean(this.startsAt) &&
    Boolean(this.endsAt) &&
    now >= this.startsAt.getTime() &&
    now <= this.endsAt.getTime()
  );
});
