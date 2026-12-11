import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';
import { baseToJSON } from 'src/common/schema.helpers';
import { tenantScoped } from 'src/common/tenant-scope.plugin';

export type SettingsDocument = HydratedDocument<Settings>;

export const PAYMENT_GATEWAYS = ['none', 'mercadopago'] as const;
export type PaymentGateway = (typeof PAYMENT_GATEWAYS)[number];

/** Pares de fontes curados (título + texto). */
export const FONT_PRESETS = [
  'romantico',
  'elegante',
  'moderno',
  'classico',
  'contemporaneo',
  'editorial',
  'urbano',
] as const;
export type FontPreset = (typeof FONT_PRESETS)[number];

/** Estilo dos cantos dos cards/botões. */
export const CORNER_STYLES = ['romantico', 'suave', 'reto'] as const;
export type CornerStyle = (typeof CORNER_STYLES)[number];

/** Layout do banner principal. Ver `types/settings.ts` no app para os rótulos. */
export const HERO_STYLES = [
  'padrao',
  'padrao_invertido',
  'imersivo',
  'minimal',
  'lateral_duplo',
  'split_sangrado',
  'faixa_compacta',
  'moldura',
] as const;
export type HeroStyle = (typeof HERO_STYLES)[number];

/* Alavancas finas do banner. `auto`/`herdar` = "o padrão do layout", que é o
 * valor histórico e o único retrocompatível: loja salva antes destes campos
 * não escolheu nada, e um default concreto reescreveria o banner dela. */
export const HERO_ALIGNS = ['auto', 'esquerda', 'centro', 'direita'] as const;
export type HeroAlign = (typeof HERO_ALIGNS)[number];

export const HERO_VERTICAL_ALIGNS = ['auto', 'topo', 'meio', 'base'] as const;
export type HeroVerticalAlign = (typeof HERO_VERTICAL_ALIGNS)[number];

export const HERO_HEIGHTS = ['auto', 'compacto', 'medio', 'cheio'] as const;
export type HeroHeight = (typeof HERO_HEIGHTS)[number];

export const HERO_OVERLAYS = ['nenhum', 'leve', 'medio', 'forte'] as const;
export type HeroOverlay = (typeof HERO_OVERLAYS)[number];

export const HERO_FONT_PRESETS = [
  'herdar',
  'romantico',
  'elegante',
  'moderno',
  'classico',
  'contemporaneo',
  'editorial',
  'urbano',
] as const;
export type HeroFontPreset = (typeof HERO_FONT_PRESETS)[number];

export const HERO_TITLE_ACCENTS = ['on', 'off'] as const;
export type HeroTitleAccent = (typeof HERO_TITLE_ACCENTS)[number];

export const HERO_SECONDARY_CTAS = ['on', 'off'] as const;
export type HeroSecondaryCta = (typeof HERO_SECONDARY_CTAS)[number];

/** Colunas da grade de produtos no desktop (string: todo o tema é string). */
export const PRODUCT_GRID_COLUMNS = ['2', '3', '4'] as const;
export type ProductGridColumns = (typeof PRODUCT_GRID_COLUMNS)[number];

/** Alinhamento do logo/nome no cabeçalho da loja. */
export const HEADER_BRAND_DISPLAYS = ['auto', 'logo', 'name', 'both'] as const;
export type HeaderBrandDisplay = (typeof HEADER_BRAND_DISPLAYS)[number];
export const HEADER_LOGO_POSITIONS = ['left', 'center'] as const;
export type HeaderLogoPosition = (typeof HEADER_LOGO_POSITIONS)[number];

/** Fundo do cabeçalho no topo da home (só vale sobre hero escuro). */
export const HEADER_STYLES = ['transparent', 'solid'] as const;
export type HeaderStyle = (typeof HEADER_STYLES)[number];

/** Acabamento dos cards de produto na vitrine. */
export const PRODUCT_CARD_STYLES = [
  'clean',
  'border',
  'shadow',
  'editorial',
] as const;
export type ProductCardStyle = (typeof PRODUCT_CARD_STYLES)[number];

/** Respiro vertical das seções de conteúdo da home. */
export const CONTENT_DENSITIES = ['airy', 'balanced', 'compact'] as const;
export type ContentDensity = (typeof CONTENT_DENSITIES)[number];

/** Proporção (aspect-ratio) das fotos de produto na vitrine. */
export const PRODUCT_IMAGE_RATIOS = [
  'square',
  'portrait45',
  'portrait34',
  'landscape',
] as const;
export type ProductImageRatio = (typeof PRODUCT_IMAGE_RATIOS)[number];

/** Comportamento do cabeçalho ao rolar: fixo no topo ou rola com a página. */
export const STICKY_HEADER_MODES = ['on', 'off'] as const;
export type StickyHeaderMode = (typeof STICKY_HEADER_MODES)[number];

/** Interação do card de produto ao passar o mouse. */
export const CARD_HOVERS = ['zoom', 'swap', 'overlay', 'none'] as const;
export type CardHover = (typeof CARD_HOVERS)[number];

/** Apresentação da seção "Momentos" na home. */
export const STORIES_LAYOUTS = ['carousel', 'marquee'] as const;
export type StoriesLayout = (typeof STORIES_LAYOUTS)[number];

/** Apresentação da seção "Coleções" na home. */
export const COLLECTIONS_LAYOUTS = ['grid', 'accordion'] as const;
export type CollectionsLayout = (typeof COLLECTIONS_LAYOUTS)[number];

/**
 * Tom da marca — preset por SEGMENTO de floricultura. Além do visual, decide
 * os textos padrão de comunicação e as sugestões de campo extra. Vazio = a
 * loja nunca escolheu um tom. Ver `types/brand-tone.ts` no app.
 */
export const BRAND_TONES = [
  '',
  'romantico',
  'sobrio',
  'corporativo',
  'botanico',
  'festivo',
] as const;
export type BrandTone = (typeof BRAND_TONES)[number];

/** Intensidade das animações da vitrine ('off' é o requisito do tom sóbrio). */
export const MOTION_LEVELS = ['full', 'subtle', 'off'] as const;
export type MotionLevel = (typeof MOTION_LEVELS)[number];

/** Desenho do loader principal. Ver `types/loading.ts` no app. */
export const LOADER_STYLES = [
  'petala',
  'floral',
  'pulso',
  'linha',
  'ponto',
  'shimmer',
] as const;
export type LoaderStyle = (typeof LOADER_STYLES)[number];

/** De onde sai a cor do loader. */
export const LOADER_COLOR_SOURCES = ['primary', 'accent', 'custom'] as const;
export type LoaderColorSource = (typeof LOADER_COLOR_SOURCES)[number];

/** Ritmo do ciclo de animação (1,5s / 1s / 0,6s). */
export const LOADER_SPEEDS = ['slow', 'normal', 'fast'] as const;
export type LoaderSpeed = (typeof LOADER_SPEEDS)[number];

/** Base do skeleton: de qual cor da loja ele é derivado. */
export const SKELETON_TINTS = ['background', 'primary', 'custom'] as const;
export type SkeletonTint = (typeof SKELETON_TINTS)[number];

/** Loader dentro dos botões durante o envio. */
export const BUTTON_LOADER_STYLES = [
  'spinner',
  'dots',
  'text',
  'none',
] as const;
export type ButtonLoaderStyle = (typeof BUTTON_LOADER_STYLES)[number];

/** Liga/desliga como string — todo o tema trafega como string. */
export const LOADER_TOGGLES = ['on', 'off'] as const;
export type LoaderToggle = (typeof LOADER_TOGGLES)[number];

/** Campos extras de pedido que a loja pode ligar no PDV e no checkout. */
export const ORDER_FIELD_KEYS = [
  'deceased',
  'company',
  'recurring',
  'restrictions',
  'cardMessage',
  'deliveryInstructions',
  'deliveryPhoto',
  'approval',
] as const;
export type OrderFieldKey = (typeof ORDER_FIELD_KEYS)[number];

/** Fonte de verdade do estoque durante o cutover (D-011, D-012). */
export const INVENTORY_SOURCES = ['product', 'balance'] as const;
export type InventorySource = (typeof INVENTORY_SOURCES)[number];

/** Textos de comunicação que a loja pode sobrescrever. */
export const MESSAGE_TEMPLATE_KEYS = [
  'orderConfirmation',
  'deliveryUpdate',
  'occasionReminder',
  'abandonedCart',
] as const;
export type MessageTemplateKey = (typeof MESSAGE_TEMPLATE_KEYS)[number];

/**
 * Identidade visual da loja. Cores em hex — o storefront as injeta como CSS
 * variables sobre o design system. Defaults = paleta editorial da plataforma.
 */
@Schema({ _id: false })
export class StoreTheme {
  /** Cor principal (botões, títulos). Default: vinho. */
  @Prop({ default: '#5c1a2a' })
  primaryColor: string;

  /** Cor de destaque (detalhes, hover). Default: dourado. */
  @Prop({ default: '#b8956a' })
  accentColor: string;

  /** Cor de fundo do site. Default: pergaminho. */
  @Prop({ default: '#f3ede4' })
  backgroundColor: string;

  /** URL do logo (upload). Vazio = usa o nome da loja em texto. */
  @Prop({ default: '' })
  logoUrl: string;

  /**
   * O que a marca do cabeçalho mostra: `auto` (logo se houver, senão o nome),
   * `logo`, `name` ou `both` (logo ao lado do nome).
   */
  @Prop({ enum: HEADER_BRAND_DISPLAYS, default: 'auto' })
  headerBrand: HeaderBrandDisplay;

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

  /** Linha curta acima do título do banner. Vazio = usa a frase da loja. */
  @Prop({ default: '' })
  heroEyebrow: string;

  /** Rótulo do botão principal do banner. Vazio = "Explorar coleção". */
  @Prop({ default: '' })
  heroCtaLabel: string;

  /** Destino do botão principal do banner. Vazio = "/produtos". */
  @Prop({ default: '' })
  heroCtaHref: string;

  /** Exibe o segundo botão do banner. */
  @Prop({ enum: HERO_SECONDARY_CTAS, default: 'on' })
  heroSecondaryCta: HeroSecondaryCta;

  /** Rótulo do segundo botão. Vazio = "Eventos & workshops". */
  @Prop({ default: '' })
  heroSecondaryCtaLabel: string;

  /** Destino do segundo botão. Vazio = "/eventos". */
  @Prop({ default: '' })
  heroSecondaryCtaHref: string;

  @Prop({ default: '' })
  instagramUrl: string;

  @Prop({ default: '' })
  facebookUrl: string;

  /** Par de fontes (título + texto). */
  @Prop({ enum: FONT_PRESETS, default: 'romantico' })
  fontPreset: FontPreset;

  /** Cantos: arredondado, suave ou reto. Padrão editorial = reto. */
  @Prop({ enum: CORNER_STYLES, default: 'reto' })
  cornerStyle: CornerStyle;

  /** Layout do banner principal da home. Padrão editorial = imersivo. */
  @Prop({ enum: HERO_STYLES, default: 'imersivo' })
  heroStyle: HeroStyle;

  /** Alinhamento horizontal do texto do banner. */
  @Prop({ enum: HERO_ALIGNS, default: 'auto' })
  heroAlign: HeroAlign;

  /** Posição vertical do texto sobre a foto do banner. */
  @Prop({ enum: HERO_VERTICAL_ALIGNS, default: 'auto' })
  heroVerticalAlign: HeroVerticalAlign;

  /** Altura do banner. */
  @Prop({ enum: HERO_HEIGHTS, default: 'auto' })
  heroHeight: HeroHeight;

  /** Intensidade do véu escuro sobre a foto do banner. */
  @Prop({ enum: HERO_OVERLAYS, default: 'medio' })
  heroOverlay: HeroOverlay;

  /** Par de fontes exclusivo do banner (`herdar` = o par do site). */
  @Prop({ enum: HERO_FONT_PRESETS, default: 'herdar' })
  heroFontPreset: HeroFontPreset;

  /** Grifo itálico nas duas últimas palavras do título. */
  @Prop({ enum: HERO_TITLE_ACCENTS, default: 'on' })
  heroTitleAccent: HeroTitleAccent;

  /** Barra de anúncio no topo do site (vazio = oculta). */
  @Prop({ default: '' })
  announcementText: string;

  /** Ícone da aba do navegador (upload). */
  @Prop({ default: '' })
  faviconUrl: string;

  /** Horários exibidos no rodapé (quebras de linha preservadas). */
  @Prop({ default: '' })
  footerHours: string;

  /** Endereço físico exibido no rodapé. */
  @Prop({ default: '' })
  footerAddress: string;

  /** Cor de fundo da faixa de anúncio (hex). Vazio = usa a cor principal. */
  @Prop({ default: '' })
  announcementBg: string;

  /** Frase da seção "manifesto" da home. Vazio = texto padrão do template. */
  @Prop({ default: '' })
  manifestoText: string;

  /** Título da chamada final (CTA) da home. */
  @Prop({ default: '' })
  ctaTitle: string;

  /** Subtítulo da chamada final (CTA) da home. */
  @Prop({ default: '' })
  ctaSubtitle: string;

  // ——— Alavancas de layout da vitrine ———
  /** Colunas da grade de produtos no desktop. */
  @Prop({ enum: PRODUCT_GRID_COLUMNS, default: '3' })
  productGridColumns: ProductGridColumns;

  /** Alinhamento do logo/nome no cabeçalho. */
  @Prop({ enum: HEADER_LOGO_POSITIONS, default: 'left' })
  headerLogoPosition: HeaderLogoPosition;

  /** Fundo do cabeçalho no topo da home. Default = comportamento histórico. */
  @Prop({ enum: HEADER_STYLES, default: 'transparent' })
  headerStyle: HeaderStyle;

  /** Acabamento dos cards de produto. */
  @Prop({ enum: PRODUCT_CARD_STYLES, default: 'clean' })
  productCardStyle: ProductCardStyle;

  /** Respiro vertical das seções de conteúdo da home. */
  @Prop({ enum: CONTENT_DENSITIES, default: 'balanced' })
  contentDensity: ContentDensity;

  /** Proporção das fotos de produto. Default = 4:5 (comportamento histórico). */
  @Prop({ enum: PRODUCT_IMAGE_RATIOS, default: 'portrait45' })
  productImageRatio: ProductImageRatio;

  /** Cabeçalho fixo ao rolar. Default = 'on' (comportamento histórico). */
  @Prop({ enum: STICKY_HEADER_MODES, default: 'on' })
  stickyHeader: StickyHeaderMode;

  /** Interação do card ao hover. Default = 'zoom' (comportamento histórico). */
  @Prop({ enum: CARD_HOVERS, default: 'zoom' })
  cardHover: CardHover;

  /** Apresentação da seção "Momentos". Default = 'carousel' (histórico). */
  @Prop({ enum: STORIES_LAYOUTS, default: 'carousel' })
  storiesLayout: StoriesLayout;

  /** Apresentação da seção "Coleções". Default = 'grid' (histórico). */
  @Prop({ enum: COLLECTIONS_LAYOUTS, default: 'grid' })
  collectionsLayout: CollectionsLayout;

  /** Substituições opcionais para as imagens dos três cards de coleções. */
  @Prop({ type: [String], default: [] })
  collectionImages: string[];

  /** Substituições opcionais para as imagens dos cinco cards de momentos. */
  @Prop({ type: [String], default: [] })
  storyImages: string[];

  /** Tom da marca (segmento). Vazio = loja sem tom escolhido. */
  @Prop({ enum: BRAND_TONES, default: '' })
  brandTone: BrandTone;

  /** Animações da vitrine. Default = 'full' (comportamento histórico). */
  @Prop({ enum: MOTION_LEVELS, default: 'full' })
  motion: MotionLevel;

  // ——— Carregamento e transições ———
  @Prop({ enum: LOADER_STYLES, default: 'petala' })
  loaderStyle: LoaderStyle;

  @Prop({ enum: LOADER_COLOR_SOURCES, default: 'primary' })
  loaderColor: LoaderColorSource;

  /** Hex usado quando `loaderColor === 'custom'`. */
  @Prop({ default: '' })
  loaderColorCustom: string;

  /** Frase sob o loader de página. Vazio = texto padrão do app. */
  @Prop({ default: '' })
  loaderText: string;

  @Prop({ enum: LOADER_TOGGLES, default: 'on' })
  loaderTextEnabled: LoaderToggle;

  @Prop({ enum: LOADER_SPEEDS, default: 'normal' })
  loaderSpeed: LoaderSpeed;

  @Prop({ enum: LOADER_TOGGLES, default: 'on' })
  skeletonEnabled: LoaderToggle;

  @Prop({ enum: SKELETON_TINTS, default: 'background' })
  skeletonTint: SkeletonTint;

  /** Hex usado quando `skeletonTint === 'custom'`. */
  @Prop({ default: '' })
  skeletonColorCustom: string;

  @Prop({ enum: BUTTON_LOADER_STYLES, default: 'spinner' })
  buttonLoaderStyle: ButtonLoaderStyle;

  @Prop({ enum: LOADER_TOGGLES, default: 'on' })
  pageLoaderEnabled: LoaderToggle;
}
const StoreThemeSchema = SchemaFactory.createForClass(StoreTheme);

/** Seções da home que a loja pode ligar/desligar e reordenar. */
export const HOME_SECTION_KEYS = [
  'hero',
  'dailyPick',
  'manifesto',
  'collections',
  'stats',
  'featured',
  'process',
  'stories',
  'events',
  'testimonials',
  'cta',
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

/** Estilo visual salvo (tema da galeria "Meus temas"). Só cores/fonte/cantos. */
@Schema({ _id: false })
export class SavedThemeStyle {
  @Prop({ default: '' })
  primaryColor: string;
  @Prop({ default: '' })
  accentColor: string;
  @Prop({ default: '' })
  backgroundColor: string;
  @Prop({ default: '' })
  fontPreset: string;
  @Prop({ default: '' })
  cornerStyle: string;
  @Prop({ default: '' })
  heroStyle: string;
  @Prop({ default: '' })
  heroAlign: string;
  @Prop({ default: '' })
  heroVerticalAlign: string;
  @Prop({ default: '' })
  heroHeight: string;
  @Prop({ default: '' })
  heroOverlay: string;
  @Prop({ default: '' })
  heroFontPreset: string;
  @Prop({ default: '' })
  heroTitleAccent: string;
  @Prop({ default: '' })
  announcementBg: string;
  @Prop({ default: '' })
  productGridColumns: string;
  @Prop({ default: '' })
  headerLogoPosition: string;
  @Prop({ default: '' })
  headerStyle: string;
  @Prop({ default: '' })
  productCardStyle: string;
  @Prop({ default: '' })
  contentDensity: string;
  @Prop({ default: '' })
  productImageRatio: string;
  @Prop({ default: '' })
  stickyHeader: string;
  @Prop({ default: '' })
  cardHover: string;
  @Prop({ default: '' })
  storiesLayout: string;
  @Prop({ default: '' })
  collectionsLayout: string;
  @Prop({ default: '' })
  motion: string;
}
const SavedThemeStyleSchema = SchemaFactory.createForClass(SavedThemeStyle);

/**
 * Campo extra de pedido ligado pela loja. `enabled` e `required` são
 * independentes: a maioria dos casos é "pergunte, mas não trave o checkout".
 */
@Schema({ _id: false })
export class OrderFieldConfig {
  @Prop({ required: true, enum: ORDER_FIELD_KEYS })
  key: OrderFieldKey;

  @Prop({ required: true, default: false })
  enabled: boolean;

  @Prop({ required: true, default: false })
  required: boolean;
}
const OrderFieldConfigSchema = SchemaFactory.createForClass(OrderFieldConfig);

/** Texto de comunicação sobrescrito pela loja. Vazio = usar o padrão do tom. */
@Schema({ _id: false })
export class MessageTemplate {
  @Prop({ required: true, enum: MESSAGE_TEMPLATE_KEYS })
  key: MessageTemplateKey;

  @Prop({ default: '', maxlength: 500 })
  body: string;
}
const MessageTemplateSchema = SchemaFactory.createForClass(MessageTemplate);

@Schema({ _id: false })
export class SavedTheme {
  @Prop({ required: true })
  id: string;
  @Prop({ required: true })
  name: string;
  @Prop({ type: SavedThemeStyleSchema, default: () => ({}) })
  style: SavedThemeStyle;
}
const SavedThemeSchema = SchemaFactory.createForClass(SavedTheme);

export const GIFT_CARD_FINISHES = ['printed', 'handwritten'] as const;
export type GiftCardFinish = (typeof GIFT_CARD_FINISHES)[number];
export const MAX_GIFT_CARD_TEMPLATES = 8;

/** Onde a mensagem cabe no verso, em % da largura/altura (0–100). */
@Schema({ _id: false })
export class GiftCardTextBox {
  @Prop({ required: true, min: 0, max: 90 })
  x: number;
  @Prop({ required: true, min: 0, max: 90 })
  y: number;
  @Prop({ required: true, min: 10, max: 100 })
  w: number;
  @Prop({ required: true, min: 10, max: 100 })
  h: number;
}
export const GiftCardTextBoxSchema =
  SchemaFactory.createForClass(GiftCardTextBox);

/**
 * Modelo de cartão que a loja vende: foto real da frente e do verso, área da
 * mensagem e acabamento. O checkout desenha a prévia 3D com ele e o pedido
 * guarda uma CÓPIA (ver `Order.giftCard.template`).
 */
@Schema({ _id: false })
export class GiftCardTemplate {
  @Prop({ required: true, match: /^[a-z0-9-]{1,40}$/ })
  id: string;

  @Prop({ required: true, maxlength: 40 })
  name: string;

  @Prop({ required: true, maxlength: 500 })
  frontImage: string;

  /** Vazio = papel padrão da plataforma. */
  @Prop({ default: '', maxlength: 500 })
  backImage: string;

  @Prop({ required: true, enum: GIFT_CARD_FINISHES, default: 'printed' })
  finish: GiftCardFinish;

  @Prop({ type: GiftCardTextBoxSchema, required: true })
  textBox: GiftCardTextBox;

  @Prop({ required: true, match: /^#[0-9a-f]{6}$/i, default: '#3b2a24' })
  inkColor: string;

  @Prop({ required: true, min: 50, max: 250, default: 100 })
  widthMm: number;

  @Prop({ required: true, min: 50, max: 250, default: 140 })
  heightMm: number;

  @Prop({ required: true, default: true })
  active: boolean;
}
const GiftCardTemplateSchema = SchemaFactory.createForClass(GiftCardTemplate);

export const DEFAULT_HOME_SECTIONS: HomeSection[] = HOME_SECTION_KEYS.map(
  (key) => ({ key, enabled: true }),
);

/** Configurações da loja — singleton POR TENANT (1 documento por loja). */
@Schema({ collection: 'settings', timestamps: true, toJSON: baseToJSON })
export class Settings {
  @Prop({ required: true, min: 0, default: 590 })
  giftCardPrice: number;

  /**
   * Modelos de cartão oferecidos no checkout. Vazio = o cartão de sempre, só
   * com o texto (sem prévia 3D). Substituído inteiro a cada gravação.
   */
  @Prop({ type: [GiftCardTemplateSchema], default: [] })
  giftCardTemplates: GiftCardTemplate[];

  /** Taxa de entrega em centavos. 0 = frete grátis. */
  @Prop({ required: true, min: 0, default: 0 })
  deliveryFee: number;

  /** Email(s) dos admins para alertas de estoque (separados por vírgula). */
  @Prop({ default: '' })
  alertEmails: string;

  /** Gateway de pagamento ativo. 'none' = fluxo WhatsApp manual. */
  @Prop({ enum: PAYMENT_GATEWAYS, default: 'none' })
  paymentGateway: PaymentGateway;

  /**
   * Se o Mercado Pago estiver indisponível, autoriza gerar um Pix direto com
   * a chave da loja. Desligado por padrão: trocar o trilho financeiro precisa
   * ser uma decisão explícita do lojista.
   */
  @Prop({ required: true, default: false })
  mercadoPagoOfflineFallbackEnabled: boolean;

  /**
   * Checkout estrito (D-008/D-013): exige cotação de entrega e de material
   * antes de fechar o pedido. Desligado por padrão — a loja migra quando a
   * vitrine já envia as cotações, e desligar é o rollback.
   */
  @Prop({ required: true, default: false })
  checkoutStrictWorkflow: boolean;

  /**
   * Fila de montagem (D-014). Desligada por padrão: a bancada só ganha jobs
   * quando a loja decidir usar o painel, e desligar volta ao fluxo anterior
   * sem apagar histórico.
   */
  @Prop({ required: true, default: false })
  assemblyQueueEnabled: boolean;

  /**
   * Aprovação do buquê pronto: antes de despachar, a loja manda a foto e o
   * comprador aprova ou pede ajuste. Desligada por padrão — ligada, o pedido
   * online não sai para entrega sem passar por ela.
   */
  @Prop({ required: true, default: false })
  bouquetApprovalEnabled: boolean;

  /** Minutos que o comprador tem para responder. */
  @Prop({ required: true, min: 1, max: 240, default: 10 })
  bouquetApprovalWindowMinutes: number;

  /**
   * Sem resposta no prazo: `ship` segue assim mesmo (silêncio vale como
   * aprovação); `hold` segura até a loja liberar. Mesmos valores de
   * `BOUQUET_TIMEOUT_ACTIONS` do pedido, repetidos para o módulo de
   * configurações não depender do de pedidos.
   */
  @Prop({ required: true, enum: ['ship', 'hold'], default: 'ship' })
  bouquetApprovalOnTimeout: 'ship' | 'hold';

  /**
   * Chave Pix DA LOJA (CPF/CNPJ, email, telefone ou aleatória). O BR Code
   * "copia e cola" é gerado com ela — o pagamento cai na conta da loja.
   * Vazio = a loja ainda não configurou; nenhum código Pix é gerado.
   */
  @Prop({ default: '' })
  pixKey: string;

  /** Nome do recebedor exibido no app do banco (razão social ou nome). */
  @Prop({ default: '' })
  pixReceiverName: string;

  /** Cidade do recebedor — exigida pelo padrão BR Code. */
  @Prop({ default: '' })
  pixCity: string;

  /** Access Token do Mercado Pago — nunca exposto em endpoints públicos. */
  @Prop({ default: '' })
  mercadoPagoAccessToken: string;

  /** Número WhatsApp da loja em formato internacional (ex: 5511999999999). */
  @Prop({ default: '' })
  whatsappNumber: string;

  /** Hora limite para aceitar entrega no mesmo dia (0–23). Padrão 16h. */
  @Prop({ min: 0, max: 23, default: 16 })
  deliveryTimeCutoffHour: number;

  /**
   * Produto em destaque como "arranjo do dia". Vazio = a seção não aparece.
   *
   * A escolha é MANUAL de propósito. Rodar um destaque automático faria o site
   * anunciar "arranjo do dia" para algo que ninguém escolheu — o rótulo promete
   * curadoria, e entregar sorteio no lugar dela é o mesmo tipo de mentira que
   * um número de prova social inventado.
   */
  @Prop({ default: '' })
  dailyPickProductId: string;

  /** Identidade visual da loja (cores, logo, hero). */
  @Prop({ type: StoreThemeSchema, default: () => ({}) })
  theme: StoreTheme;

  /** Ordem e visibilidade das seções da home. */
  @Prop({ type: [HomeSectionSchema], default: () => DEFAULT_HOME_SECTIONS })
  homeSections: HomeSection[];

  @Prop({ type: [SavedThemeSchema], default: [] })
  savedThemes: SavedTheme[];

  /**
   * Campos extras de pedido. Default `[]` — e não "todos desligados": a lista
   * é reconciliada no app (`mergeOrderFields`), então guardar o vazio evita
   * gravar oito documentos idênticos em toda loja que nunca abriu a tela.
   */
  @Prop({ type: [OrderFieldConfigSchema], default: [] })
  orderFields: OrderFieldConfig[];

  /** Textos de comunicação sobrescritos pela loja (o resto vem do tom). */
  @Prop({ type: [MessageTemplateSchema], default: [] })
  messageTemplates: MessageTemplate[];

  /**
   * Quem manda no estoque desta loja (D-011, D-012).
   *
   * `product` é o legado: `Product.stock` decide se há saldo. `balance` é o
   * destino: a projeção de saldo e as reservas decidem, e `Product.stock`
   * vira espelho de compatibilidade. Trocar é o kill switch do cutover, e é
   * por loja de propósito — um canário não arrasta a plataforma.
   */
  @Prop({ required: true, enum: INVENTORY_SOURCES, default: 'product' })
  inventorySourceOfTruth: InventorySource;
}

export const SettingsSchema = SchemaFactory.createForClass(Settings);
// `indexTenantId: false`: o índice único abaixo já cobre { tenantId: 1 }.
tenantScoped(SettingsSchema, { indexTenantId: false });

// Garante o singleton por loja mesmo sob corrida de upserts.
SettingsSchema.index({ tenantId: 1 }, { unique: true });
