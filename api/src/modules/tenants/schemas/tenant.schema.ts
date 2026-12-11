import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';
import { baseToJSON } from 'src/common/schema.helpers';
import {
  DEFAULT_LOCALE,
  SUPPORTED_LOCALES,
  type Locale,
} from 'src/common/i18n/locales';

/**
 * Identificadores persistidos dos planos.
 *
 * `pro` continua significando Profissional para preservar todas as lojas e
 * assinaturas criadas antes da introdução da nova grade de preços.
 */
export const TENANT_PLANS = ['free', 'essential', 'pro', 'complete'] as const;
export type TenantPlan = (typeof TENANT_PLANS)[number];

export const TENANT_STATUSES = ['active', 'suspended'] as const;
export type TenantStatus = (typeof TENANT_STATUSES)[number];

/** Estado da verificação de posse do domínio próprio. */
export const DOMAIN_STATUSES = ['pending', 'verified'] as const;
export type CustomDomainStatus = (typeof DOMAIN_STATUSES)[number];

/** Subdomínio do registro TXT usado para provar posse. */
export const DOMAIN_VERIFY_PREFIX = '_flora-verify';

/** Virtuais resolvidos (ver `effectivePlan` / `inTrial` no fim do arquivo). */
export interface TenantVirtuals {
  /** Plano que vale AGORA, já considerando trial e período de graça. */
  readonly effectivePlan: TenantPlan;
  /** `true` durante o teste gratuito (loja que ainda não pagou). */
  readonly inTrial: boolean;
  /**
   * `true` quando a vitrine PÚBLICA deve aparecer: loja ativa e já publicada
   * (`goLiveAt` no passado). Enquanto `false`, o storefront mostra "em
   * preparação" — mas o painel do lojista funciona normalmente para configurar.
   */
  readonly isLive: boolean;
}

export type TenantDocument = HydratedDocument<Tenant> & TenantVirtuals;

/**
 * Respostas da fase de descoberta do onboarding. Guardadas para suporte e para
 * reexecutar a personalização; os enums vivem em `types/settings.ts` (front) —
 * aqui são String livres para não duplicar a lista dos dois lados.
 */
@Schema({ _id: false })
export class StoreProfile {
  @Prop({ type: String, default: null })
  personality: string | null;

  @Prop({ type: [String], default: [] })
  occasions: string[];

  @Prop({ type: String, default: null })
  goal: string | null;

  @Prop({ type: String, default: '' })
  region: string;
}
const StoreProfileSchema = SchemaFactory.createForClass(StoreProfile);

/**
 * Uma loja (floricultura) do SaaS. É a ÚNICA coleção de negócio sem escopo de
 * tenant — todas as demais carregam `tenantId` apontando para cá.
 * Resolução: `{slug}.{PLATFORM_DOMAIN}` ou `customDomain` exato.
 */
@Schema({ collection: 'tenants', timestamps: true, toJSON: baseToJSON })
export class Tenant {
  @Prop({ default: '', uppercase: true, trim: true })
  referralCode: string;

  @Prop({ type: Types.ObjectId, default: null, index: true })
  referredByTenantId: Types.ObjectId | null;

  @Prop({ required: true, trim: true })
  name: string;

  /** Subdomínio da loja na plataforma (único, imutável após criação). */
  @Prop({ required: true, unique: true, lowercase: true, trim: true, index: true })
  slug: string;

  /**
   * Domínio próprio (ex.: "www.minhaflora.com.br"). Exclusivo do plano pro.
   * SÓ passa a rotear tráfego depois de `customDomainStatus === 'verified'` —
   * sem prova de posse, qualquer lojista poderia reivindicar o domínio de
   * outra pessoa e sequestrar a resolução de host da plataforma.
   */
  @Prop({ type: String, default: null, lowercase: true, trim: true })
  customDomain: string | null;

  @Prop({ enum: DOMAIN_STATUSES, default: 'pending', index: true })
  customDomainStatus: CustomDomainStatus;

  /**
   * Valor que o lojista publica num registro TXT `_flora-verify.<domínio>`
   * para provar que controla o DNS. Aleatório por loja e por domínio.
   */
  @Prop({ type: String, default: null })
  customDomainToken: string | null;

  /** Quando a posse foi confirmada (usado pelo emissor de certificado). */
  @Prop({ type: Date, default: null })
  customDomainVerifiedAt: Date | null;

  @Prop({ enum: TENANT_STATUSES, default: 'active', index: true })
  status: TenantStatus;

  @Prop({ enum: TENANT_PLANS, default: 'free' })
  plan: TenantPlan;

  /** Início da vigência do plano pago (null = nunca assinou). */
  @Prop({ type: Date, default: null })
  planActivatedAt: Date | null;

  /** ID da assinatura (preapproval) no Mercado Pago da PLATAFORMA. */
  @Prop({ type: String, default: null })
  mpPreapprovalId: string | null;

  /** Plano escolhido no checkout, aplicado quando o webhook autorizar. */
  @Prop({ enum: TENANT_PLANS, type: String, default: null })
  pendingPlan: Exclude<TenantPlan, 'free'> | null;

  /**
   * Fim do teste gratuito. Enquanto está no futuro, a loja tem os limites do
   * `trialPlan` (pro, por padrão) sem `plan` deixar de ser 'free' — o campo `plan` continua
   * refletindo apenas o que foi PAGO, o que mantém o billing simples de
   * auditar. Quem resolve os dois é o virtual `effectivePlan`.
   */
  @Prop({ type: Date, default: null })
  trialEndsAt: Date | null;

  /**
   * Plano que o teste gratuito libera. O cadastro comum ganha o Profissional
   * (default); a plataforma pode conceder outro como cortesia (ex.: Completo
   * para uma cliente parceira) sem marcar a loja como assinante. Ao vencer o
   * `trialEndsAt` a loja volta ao Grátis pelo mesmo caminho do teste comum.
   */
  @Prop({ enum: TENANT_PLANS.filter((p) => p !== 'free'), type: String, default: 'pro' })
  trialPlan: Exclude<TenantPlan, 'free'>;

  /**
   * Quando a cobrança começou a falhar (assinatura `paused`/`cancelled` pelo
   * gateway). Dispara o período de graça: a loja mantém os recursos do pro por
   * DUNNING_GRACE_DAYS enquanto recebe os avisos. null = em dia.
   */
  @Prop({ type: Date, default: null })
  pastDueSince: Date | null;

  /** Quantos avisos de cobrança já saíram nesta inadimplência (0–3). */
  @Prop({ type: Number, default: 0 })
  dunningNoticesSent: number;

  /** Marcado ao concluir o wizard de configuração inicial do painel. */
  @Prop({ default: false })
  onboardingCompleted: boolean;

  /**
   * Quando a loja foi PUBLICADA (go-live). `null` = rascunho: existe no painel,
   * o lojista configura à vontade, mas a vitrine pública fica em "preparação".
   * Só vira data depois que o lojista aprova o checklist de pré-voo e publica —
   * evita loja "crua" (sem produto/pagamento) exposta ao cliente. A migração de
   * backfill preenche as lojas existentes com `createdAt` para nenhuma sair do
   * ar; cadastros novos nascem em rascunho.
   */
  @Prop({ type: Date, default: null, index: true })
  goLiveAt: Date | null;

  /** Quando enviamos o lembrete de onboarding (null = ainda não enviado). */
  @Prop({ type: Date, default: null })
  onboardingNudgedAt: Date | null;

  /**
   * MERCADO da loja (ISO 3166-1 alpha-2). Eixo SEPARADO do idioma: dirige os
   * defaults de moeda e fuso, o formato de endereço, a máscara de telefone e
   * as regras fiscais. Nunca derivado de `defaultLocale` — um comprador lendo
   * a vitrine em inglês continua comprando de uma loja brasileira.
   */
  @Prop({ required: true, default: 'BR', uppercase: true, trim: true, index: true })
  region: string;

  /**
   * ISO-4217. Governa a EXIBIÇÃO do preço, nunca o valor — os documentos
   * seguem guardando inteiros em centavos e nenhuma conversão de câmbio
   * acontece em lugar nenhum.
   *
   * Campo PRÓPRIO, e não um getter sobre `region`: a relação não é 1:1 (a zona
   * do euro tem dezenove regiões e uma moeda). `region` só preenche o default
   * no cadastro; depois os dois são independentes.
   */
  @Prop({ required: true, default: 'BRL', uppercase: true, trim: true })
  currency: string;

  /**
   * Fuso IANA. Define QUANDO O DIA DA LOJA VIRA: buckets diários de métrica,
   * janelas de entrega e flor do dia. Não é apresentação — é regra de negócio,
   * e não segue o fuso de quem está lendo. Um lojista de São Paulo viajando
   * precisa ver o dia da loja dele, não o do lugar onde está.
   *
   * Também é campo próprio: um país pode ter vários fusos (o Brasil tem
   * quatro), então derivar de `region` só acertaria o caso comum.
   */
  @Prop({ required: true, default: 'America/Sao_Paulo', trim: true })
  timeZone: string;

  /** Idioma padrão da VITRINE — serve o visitante que não expressou preferência. */
  @Prop({ required: true, enum: SUPPORTED_LOCALES, default: DEFAULT_LOCALE })
  defaultLocale: Locale;

  /**
   * Idiomas que a vitrine oferece. Comprimento 1 (o caso de toda loja hoje) =
   * monolíngue: sem prefixo de URL, sem hreflang, sem catálogo extra e sem
   * `Vary: Accept-Language`. A loja monolíngue não paga nada pelo recurso.
   *
   * INVARIANTE: `defaultLocale` sempre pertence a esta lista.
   */
  @Prop({
    type: [String],
    enum: SUPPORTED_LOCALES,
    default: (): Locale[] => [DEFAULT_LOCALE],
  })
  supportedLocales: Locale[];

  /** Respostas da descoberta do onboarding (personalidade, ocasiões, meta). */
  @Prop({ type: StoreProfileSchema, default: () => ({}) })
  profile: StoreProfile;

  createdAt: Date;
}

/** Dias de teste gratuito do plano Profissional concedidos no cadastro. */
export const TRIAL_DAYS = 14;

/**
 * Dias que a loja continua com os recursos do pro depois de a cobrança falhar.
 * Rebaixar na hora é o que transforma um cartão vencido em churn involuntário —
 * a loja descobre no pior momento possível que perdeu o gateway de pagamento.
 */
export const DUNNING_GRACE_DAYS = 7;

export const TenantSchema = SchemaFactory.createForClass(Tenant);

/**
 * Plano que VALE AGORA, considerando teste gratuito e período de graça.
 *
 * Todo o resto do sistema (limites de plano, guards, `currentTenant().plan`)
 * consome isto e não o campo `plan` cru — assim trial e dunning funcionam sem
 * espalhar `if (trial)` por products, settings e billing.
 */
TenantSchema.virtual('effectivePlan').get(function (this: Tenant): TenantPlan {
  const now = Date.now();

  // Assinatura paga: continua valendo durante a graça da inadimplência.
  if (this.plan !== 'free') {
    if (!this.pastDueSince) return this.plan;
    const graceEnd =
      this.pastDueSince.getTime() + DUNNING_GRACE_DAYS * 24 * 60 * 60 * 1000;
    return now <= graceEnd ? this.plan : 'free';
  }

  // Teste gratuito ainda válido.
  if (this.trialEndsAt && this.trialEndsAt.getTime() > now) return this.trialPlan ?? 'pro';

  return 'free';
});

/** `true` enquanto a loja está no teste gratuito (nunca pagou ainda). */
TenantSchema.virtual('inTrial').get(function (this: Tenant): boolean {
  return (
    this.plan === 'free' &&
    Boolean(this.trialEndsAt && this.trialEndsAt.getTime() > Date.now())
  );
});

/** Vitrine pública visível: loja ativa E publicada (`goLiveAt` no passado). */
TenantSchema.virtual('isLive').get(function (this: Tenant): boolean {
  return (
    this.status === 'active' &&
    Boolean(this.goLiveAt && this.goLiveAt.getTime() <= Date.now())
  );
});

// Único quando presente. `partialFilterExpression` (e não `sparse`): o campo
// tem default null, e índice sparse INDEXA null — dois tenants sem domínio
// próprio colidiriam com duplicate key no segundo cadastro.
TenantSchema.index(
  { customDomain: 1 },
  { unique: true, partialFilterExpression: { customDomain: { $type: 'string' } } },
);
TenantSchema.index(
  { referralCode: 1 },
  { unique: true, partialFilterExpression: { referralCode: { $gt: '' } } },
);
