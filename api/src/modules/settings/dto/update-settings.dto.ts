import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsEnum,
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  Max,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  BRAND_TONES,
  BUTTON_LOADER_STYLES,
  LOADER_COLOR_SOURCES,
  LOADER_SPEEDS,
  LOADER_STYLES,
  LOADER_TOGGLES,
  SKELETON_TINTS,
  CONTENT_DENSITIES,
  CARD_HOVERS,
  COLLECTIONS_LAYOUTS,
  CORNER_STYLES,
  INVENTORY_SOURCES,
  MESSAGE_TEMPLATE_KEYS,
  MOTION_LEVELS,
  ORDER_FIELD_KEYS,
  FONT_PRESETS,
  GIFT_CARD_FINISHES,
  MAX_GIFT_CARD_TEMPLATES,
  HERO_ALIGNS,
  HERO_FONT_PRESETS,
  HERO_HEIGHTS,
  HERO_OVERLAYS,
  HERO_SECONDARY_CTAS,
  HERO_TITLE_ACCENTS,
  HERO_VERTICAL_ALIGNS,
  HEADER_BRAND_DISPLAYS,
  HEADER_LOGO_POSITIONS,
  HEADER_STYLES,
  HERO_STYLES,
  HOME_SECTION_KEYS,
  PAYMENT_GATEWAYS,
  PRODUCT_CARD_STYLES,
  PRODUCT_GRID_COLUMNS,
  PRODUCT_IMAGE_RATIOS,
  STICKY_HEADER_MODES,
  STORIES_LAYOUTS,
  type BrandTone,
  type ButtonLoaderStyle,
  type LoaderColorSource,
  type LoaderSpeed,
  type LoaderStyle,
  type LoaderToggle,
  type SkeletonTint,
  type ContentDensity,
  type CardHover,
  type CollectionsLayout,
  type CornerStyle,
  type MessageTemplateKey,
  type MotionLevel,
  type OrderFieldKey,
  type FontPreset,
  type GiftCardFinish,
  type HeaderBrandDisplay,
  type HeaderLogoPosition,
  type HeaderStyle,
  type HeroAlign,
  type HeroFontPreset,
  type HeroHeight,
  type HeroOverlay,
  type HeroSecondaryCta,
  type HeroStyle,
  type HeroTitleAccent,
  type HeroVerticalAlign,
  type HomeSectionKey,
  type PaymentGateway,
  type ProductCardStyle,
  type ProductGridColumns,
  type ProductImageRatio,
  type StickyHeaderMode,
  type StoriesLayout,
} from '../schemas/settings.schema';

const HEX_COLOR = /^#[0-9a-fA-F]{6}$/;
const HEX_COLOR_MSG = 'Cor inválida: use o formato #rrggbb.';

export class StoreThemeDto {
  @ApiPropertyOptional({ example: '#7a2e3d' })
  @IsOptional()
  @Matches(HEX_COLOR, { message: HEX_COLOR_MSG })
  primaryColor?: string;

  @ApiPropertyOptional({ example: '#c9974d' })
  @IsOptional()
  @Matches(HEX_COLOR, { message: HEX_COLOR_MSG })
  accentColor?: string;

  @ApiPropertyOptional({ example: '#fbf6f2' })
  @IsOptional()
  @Matches(HEX_COLOR, { message: HEX_COLOR_MSG })
  backgroundColor?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(500)
  logoUrl?: string;

  @ApiPropertyOptional({ enum: HEADER_BRAND_DISPLAYS })
  @IsOptional()
  @IsIn(HEADER_BRAND_DISPLAYS)
  headerBrand?: HeaderBrandDisplay;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(160)
  tagline?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(120)
  heroTitle?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(240)
  heroSubtitle?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(500)
  heroImage?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(300)
  instagramUrl?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(300)
  facebookUrl?: string;

  @ApiPropertyOptional({ enum: FONT_PRESETS })
  @IsOptional()
  @IsIn(FONT_PRESETS)
  fontPreset?: FontPreset;

  @ApiPropertyOptional({ enum: CORNER_STYLES })
  @IsOptional()
  @IsIn(CORNER_STYLES)
  cornerStyle?: CornerStyle;

  @ApiPropertyOptional({ enum: HERO_STYLES })
  @IsOptional()
  @IsIn(HERO_STYLES)
  heroStyle?: HeroStyle;

  @ApiPropertyOptional({ description: 'Linha curta acima do título do banner.' })
  @IsOptional()
  @IsString()
  @MaxLength(80)
  heroEyebrow?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(40)
  heroCtaLabel?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(200)
  heroCtaHref?: string;

  @ApiPropertyOptional({ enum: HERO_SECONDARY_CTAS })
  @IsOptional()
  @IsIn(HERO_SECONDARY_CTAS)
  heroSecondaryCta?: HeroSecondaryCta;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(40)
  heroSecondaryCtaLabel?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(200)
  heroSecondaryCtaHref?: string;

  @ApiPropertyOptional({ enum: HERO_ALIGNS })
  @IsOptional()
  @IsIn(HERO_ALIGNS)
  heroAlign?: HeroAlign;

  @ApiPropertyOptional({ enum: HERO_VERTICAL_ALIGNS })
  @IsOptional()
  @IsIn(HERO_VERTICAL_ALIGNS)
  heroVerticalAlign?: HeroVerticalAlign;

  @ApiPropertyOptional({ enum: HERO_HEIGHTS })
  @IsOptional()
  @IsIn(HERO_HEIGHTS)
  heroHeight?: HeroHeight;

  @ApiPropertyOptional({ enum: HERO_OVERLAYS })
  @IsOptional()
  @IsIn(HERO_OVERLAYS)
  heroOverlay?: HeroOverlay;

  @ApiPropertyOptional({ enum: HERO_FONT_PRESETS })
  @IsOptional()
  @IsIn(HERO_FONT_PRESETS)
  heroFontPreset?: HeroFontPreset;

  @ApiPropertyOptional({ enum: HERO_TITLE_ACCENTS })
  @IsOptional()
  @IsIn(HERO_TITLE_ACCENTS)
  heroTitleAccent?: HeroTitleAccent;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(160)
  announcementText?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(500)
  faviconUrl?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(160)
  footerHours?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(200)
  footerAddress?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(7)
  announcementBg?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(280)
  manifestoText?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(120)
  ctaTitle?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(200)
  ctaSubtitle?: string;

  @ApiPropertyOptional({ enum: PRODUCT_GRID_COLUMNS })
  @IsOptional()
  @IsIn(PRODUCT_GRID_COLUMNS)
  productGridColumns?: ProductGridColumns;

  @ApiPropertyOptional({ enum: HEADER_LOGO_POSITIONS })
  @IsOptional()
  @IsIn(HEADER_LOGO_POSITIONS)
  headerLogoPosition?: HeaderLogoPosition;

  @ApiPropertyOptional({ enum: HEADER_STYLES })
  @IsOptional()
  @IsIn(HEADER_STYLES)
  headerStyle?: HeaderStyle;

  @ApiPropertyOptional({ enum: PRODUCT_CARD_STYLES })
  @IsOptional()
  @IsIn(PRODUCT_CARD_STYLES)
  productCardStyle?: ProductCardStyle;

  @ApiPropertyOptional({ enum: CONTENT_DENSITIES })
  @IsOptional()
  @IsIn(CONTENT_DENSITIES)
  contentDensity?: ContentDensity;

  @ApiPropertyOptional({ enum: PRODUCT_IMAGE_RATIOS })
  @IsOptional()
  @IsIn(PRODUCT_IMAGE_RATIOS)
  productImageRatio?: ProductImageRatio;

  @ApiPropertyOptional({ enum: STICKY_HEADER_MODES })
  @IsOptional()
  @IsIn(STICKY_HEADER_MODES)
  stickyHeader?: StickyHeaderMode;

  @ApiPropertyOptional({ enum: CARD_HOVERS })
  @IsOptional()
  @IsIn(CARD_HOVERS)
  cardHover?: CardHover;

  @ApiPropertyOptional({ enum: STORIES_LAYOUTS })
  @IsOptional()
  @IsIn(STORIES_LAYOUTS)
  storiesLayout?: StoriesLayout;

  @ApiPropertyOptional({ enum: COLLECTIONS_LAYOUTS })
  @IsOptional()
  @IsIn(COLLECTIONS_LAYOUTS)
  collectionsLayout?: CollectionsLayout;

  @ApiPropertyOptional({ type: [String], description: 'Imagens dos três cards de coleções.' })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(3)
  @IsString({ each: true })
  @MaxLength(500, { each: true })
  collectionImages?: string[];

  @ApiPropertyOptional({ type: [String], description: 'Imagens dos cinco cards de momentos.' })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(5)
  @IsString({ each: true })
  @MaxLength(500, { each: true })
  storyImages?: string[];

  @ApiPropertyOptional({ enum: BRAND_TONES, description: 'Tom da marca (segmento).' })
  @IsOptional()
  @IsIn(BRAND_TONES)
  brandTone?: BrandTone;

  @ApiPropertyOptional({ enum: MOTION_LEVELS, description: 'Animações da vitrine.' })
  @IsOptional()
  @IsIn(MOTION_LEVELS)
  motion?: MotionLevel;

  // ——— Carregamento e transições ———
  @ApiPropertyOptional({ enum: LOADER_STYLES })
  @IsOptional()
  @IsIn(LOADER_STYLES)
  loaderStyle?: LoaderStyle;

  @ApiPropertyOptional({ enum: LOADER_COLOR_SOURCES })
  @IsOptional()
  @IsIn(LOADER_COLOR_SOURCES)
  loaderColor?: LoaderColorSource;

  @ApiPropertyOptional({ example: '#c9974d' })
  @IsOptional()
  @IsString()
  @MaxLength(7)
  loaderColorCustom?: string;

  @ApiPropertyOptional({ example: 'Preparando seu arranjo…' })
  @IsOptional()
  @IsString()
  @MaxLength(60)
  loaderText?: string;

  @ApiPropertyOptional({ enum: LOADER_TOGGLES })
  @IsOptional()
  @IsIn(LOADER_TOGGLES)
  loaderTextEnabled?: LoaderToggle;

  @ApiPropertyOptional({ enum: LOADER_SPEEDS })
  @IsOptional()
  @IsIn(LOADER_SPEEDS)
  loaderSpeed?: LoaderSpeed;

  @ApiPropertyOptional({ enum: LOADER_TOGGLES })
  @IsOptional()
  @IsIn(LOADER_TOGGLES)
  skeletonEnabled?: LoaderToggle;

  @ApiPropertyOptional({ enum: SKELETON_TINTS })
  @IsOptional()
  @IsIn(SKELETON_TINTS)
  skeletonTint?: SkeletonTint;

  @ApiPropertyOptional({ example: '#efe7dd' })
  @IsOptional()
  @IsString()
  @MaxLength(7)
  skeletonColorCustom?: string;

  @ApiPropertyOptional({ enum: BUTTON_LOADER_STYLES })
  @IsOptional()
  @IsIn(BUTTON_LOADER_STYLES)
  buttonLoaderStyle?: ButtonLoaderStyle;

  @ApiPropertyOptional({ enum: LOADER_TOGGLES })
  @IsOptional()
  @IsIn(LOADER_TOGGLES)
  pageLoaderEnabled?: LoaderToggle;
}

export class HomeSectionDto {
  @ApiProperty({ enum: HOME_SECTION_KEYS })
  @IsIn(HOME_SECTION_KEYS)
  key: HomeSectionKey;

  @ApiProperty()
  @IsBoolean()
  enabled: boolean;
}

/** Estilo visual salvo (cores/fonte/cantos/hero/faixa). Strings livres. */
export class SavedThemeStyleDto {
  @IsOptional() @IsString() @MaxLength(7) primaryColor?: string;
  @IsOptional() @IsString() @MaxLength(7) accentColor?: string;
  @IsOptional() @IsString() @MaxLength(7) backgroundColor?: string;
  @IsOptional() @IsString() @MaxLength(20) fontPreset?: string;
  @IsOptional() @IsString() @MaxLength(20) cornerStyle?: string;
  @IsOptional() @IsString() @MaxLength(20) heroStyle?: string;
  @IsOptional() @IsString() @MaxLength(10) heroAlign?: string;
  @IsOptional() @IsString() @MaxLength(10) heroVerticalAlign?: string;
  @IsOptional() @IsString() @MaxLength(10) heroHeight?: string;
  @IsOptional() @IsString() @MaxLength(10) heroOverlay?: string;
  @IsOptional() @IsString() @MaxLength(16) heroFontPreset?: string;
  @IsOptional() @IsString() @MaxLength(4) heroTitleAccent?: string;
  @IsOptional() @IsString() @MaxLength(7) announcementBg?: string;
  @IsOptional() @IsString() @MaxLength(2) productGridColumns?: string;
  @IsOptional() @IsString() @MaxLength(10) headerLogoPosition?: string;
  @IsOptional() @IsString() @MaxLength(12) headerStyle?: string;
  @IsOptional() @IsString() @MaxLength(12) productCardStyle?: string;
  @IsOptional() @IsString() @MaxLength(12) contentDensity?: string;
  /*
   * As cinco alavancas abaixo faltavam aqui enquanto já existiam no schema
   * Mongoose e na lista `THEME_STYLE_KEYS` do app. Como o ValidationPipe roda
   * com `forbidNonWhitelisted`, salvar um tema em "Meus temas" devolvia 400 e
   * o lojista via "Erro ao salvar o tema" sem nenhuma pista do motivo.
   * `scripts/check-settings-contract.mjs` passou a barrar essa divergência.
   */
  @IsOptional() @IsString() @MaxLength(12) productImageRatio?: string;
  @IsOptional() @IsString() @MaxLength(12) stickyHeader?: string;
  @IsOptional() @IsString() @MaxLength(12) cardHover?: string;
  @IsOptional() @IsString() @MaxLength(12) storiesLayout?: string;
  @IsOptional() @IsString() @MaxLength(12) collectionsLayout?: string;
  @IsOptional() @IsString() @MaxLength(12) motion?: string;
}

/** Campo extra de pedido ligado pela loja (PDV + checkout). */
export class OrderFieldConfigDto {
  @ApiProperty({ enum: ORDER_FIELD_KEYS })
  @IsIn(ORDER_FIELD_KEYS)
  key: OrderFieldKey;

  @ApiProperty()
  @IsBoolean()
  enabled: boolean;

  @ApiProperty()
  @IsBoolean()
  required: boolean;
}

/** Texto de comunicação sobrescrito pela loja. Vazio = padrão do tom. */
export class MessageTemplateDto {
  @ApiProperty({ enum: MESSAGE_TEMPLATE_KEYS })
  @IsIn(MESSAGE_TEMPLATE_KEYS)
  key: MessageTemplateKey;

  @ApiProperty()
  @IsString()
  @MaxLength(500)
  body: string;
}

export class SavedThemeDto {
  @ApiProperty()
  @IsString()
  @MaxLength(60)
  id: string;

  @ApiProperty()
  @IsString()
  @MinLength(1)
  @MaxLength(60)
  name: string;

  @ApiProperty({ type: SavedThemeStyleDto })
  @ValidateNested()
  @Type(() => SavedThemeStyleDto)
  style: SavedThemeStyleDto;
}

/** Área da mensagem no verso, em % (0–100). */
export class GiftCardTextBoxDto {
  @ApiProperty({ minimum: 0, maximum: 90 })
  @IsNumber()
  @Min(0)
  @Max(90)
  x: number;

  @ApiProperty({ minimum: 0, maximum: 90 })
  @IsNumber()
  @Min(0)
  @Max(90)
  y: number;

  @ApiProperty({ minimum: 10, maximum: 100 })
  @IsNumber()
  @Min(10)
  @Max(100)
  w: number;

  @ApiProperty({ minimum: 10, maximum: 100 })
  @IsNumber()
  @Min(10)
  @Max(100)
  h: number;
}

/** Modelo de cartão oferecido no checkout (foto real da frente e do verso). */
export class GiftCardTemplateDto {
  @ApiProperty({ example: 'redoute-rosas-brancas' })
  @IsString()
  @Matches(/^[a-z0-9-]{1,40}$/)
  id: string;

  @ApiProperty({ example: 'Rosas brancas' })
  @IsString()
  @MinLength(1)
  @MaxLength(40)
  name: string;

  @ApiProperty({ description: 'Foto da frente: caminho do site ou URL https.' })
  @IsString()
  @MaxLength(500)
  @Matches(/^(\/\S*|https:\/\/\S+)$/)
  frontImage: string;

  @ApiProperty({ description: 'Foto do verso. Vazio = papel padrão.' })
  @IsString()
  @MaxLength(500)
  @Matches(/^$|^(\/\S*|https:\/\/\S+)$/)
  backImage: string;

  @ApiProperty({ enum: GIFT_CARD_FINISHES })
  @IsIn(GIFT_CARD_FINISHES)
  finish: GiftCardFinish;

  @ApiProperty({ type: GiftCardTextBoxDto })
  @ValidateNested()
  @Type(() => GiftCardTextBoxDto)
  textBox: GiftCardTextBoxDto;

  @ApiProperty({ example: '#3b2a24' })
  @Matches(HEX_COLOR, { message: HEX_COLOR_MSG })
  inkColor: string;

  @ApiProperty({ minimum: 50, maximum: 250, example: 100 })
  @IsNumber()
  @Min(50)
  @Max(250)
  widthMm: number;

  @ApiProperty({ minimum: 50, maximum: 250, example: 140 })
  @IsNumber()
  @Min(50)
  @Max(250)
  heightMm: number;

  @ApiProperty()
  @IsBoolean()
  active: boolean;
}

export class UpdateSettingsDto {
  @ApiPropertyOptional({ description: 'Preço do cartão com mensagem em centavos', example: 590 })
  @IsOptional()
  @IsInt()
  @Min(0)
  giftCardPrice?: number;

  @ApiPropertyOptional({
    type: [GiftCardTemplateDto],
    description: 'Modelos de cartão do checkout. Substitui a lista inteira.',
  })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(MAX_GIFT_CARD_TEMPLATES)
  @ValidateNested({ each: true })
  @Type(() => GiftCardTemplateDto)
  giftCardTemplates?: GiftCardTemplateDto[];

  @ApiPropertyOptional({ description: 'Taxa de entrega em centavos. 0 = grátis.', example: 1500 })
  @IsOptional()
  @IsInt()
  @Min(0)
  deliveryFee?: number;

  @ApiPropertyOptional({ description: 'Emails dos admins para alertas (separados por vírgula).' })
  @IsOptional()
  @IsString()
  alertEmails?: string;

  @ApiPropertyOptional({ enum: PAYMENT_GATEWAYS, description: 'Gateway de pagamento ativo.' })
  @IsOptional()
  @IsEnum(PAYMENT_GATEWAYS)
  paymentGateway?: PaymentGateway;

  @ApiPropertyOptional({
    description:
      'Autoriza Pix direto da loja quando o Mercado Pago estiver indisponível.',
  })
  @IsOptional()
  @IsBoolean()
  mercadoPagoOfflineFallbackEnabled?: boolean;

  @ApiPropertyOptional({
    description:
      'Checkout estrito: exige cotação de entrega e de disponibilidade material.',
  })
  @IsOptional()
  @IsBoolean()
  checkoutStrictWorkflow?: boolean;

  @ApiPropertyOptional({
    description: 'Cria jobs de montagem para os itens compostos dos pedidos.',
  })
  @IsOptional()
  @IsBoolean()
  assemblyQueueEnabled?: boolean;

  @ApiPropertyOptional({
    description:
      'Exige a aprovação do buquê pronto (foto) antes de despachar o pedido.',
  })
  @IsOptional()
  @IsBoolean()
  bouquetApprovalEnabled?: boolean;

  @ApiPropertyOptional({
    description: 'Minutos que o comprador tem para aprovar a foto (1–240).',
    example: 10,
  })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(240)
  bouquetApprovalWindowMinutes?: number;

  @ApiPropertyOptional({
    enum: ['ship', 'hold'],
    description:
      'Sem resposta no prazo: `ship` segue assim mesmo; `hold` espera a loja liberar.',
  })
  @IsOptional()
  @IsIn(['ship', 'hold'])
  bouquetApprovalOnTimeout?: 'ship' | 'hold';

  @ApiPropertyOptional({ description: 'Access Token do Mercado Pago (admin-only).' })
  @IsOptional()
  @IsString()
  @MaxLength(512)
  mercadoPagoAccessToken?: string;

  @ApiPropertyOptional({ description: 'Chave Pix da loja (CPF/CNPJ, email, telefone ou aleatória).' })
  @IsOptional()
  @IsString()
  @MaxLength(77)
  pixKey?: string;

  @ApiPropertyOptional({ description: 'Nome do recebedor do Pix.' })
  @IsOptional()
  @IsString()
  @MaxLength(25)
  pixReceiverName?: string;

  @ApiPropertyOptional({ description: 'Cidade do recebedor do Pix.' })
  @IsOptional()
  @IsString()
  @MaxLength(15)
  pixCity?: string;

  @ApiPropertyOptional({ description: 'Número WhatsApp da loja (ex: 5511999999999).' })
  @IsOptional()
  @IsString()
  whatsappNumber?: string;

  @ApiPropertyOptional({ description: 'Hora limite para entrega no mesmo dia (0–23).', example: 16 })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(23)
  deliveryTimeCutoffHour?: number;

  @ApiPropertyOptional({ description: 'Produto do "arranjo do dia" (vazio remove).' })
  @IsOptional()
  @IsString()
  @MaxLength(64)
  dailyPickProductId?: string;

  @ApiPropertyOptional({ type: StoreThemeDto, description: 'Identidade visual da loja.' })
  @IsOptional()
  @ValidateNested()
  @Type(() => StoreThemeDto)
  theme?: StoreThemeDto;

  @ApiPropertyOptional({
    type: [HomeSectionDto],
    description: 'Ordem e visibilidade das seções da home.',
  })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(HOME_SECTION_KEYS.length)
  @ValidateNested({ each: true })
  @Type(() => HomeSectionDto)
  homeSections?: HomeSectionDto[];

  @ApiPropertyOptional({ type: [SavedThemeDto], description: 'Temas salvos pela loja.' })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(24)
  @ValidateNested({ each: true })
  @Type(() => SavedThemeDto)
  savedThemes?: SavedThemeDto[];

  @ApiPropertyOptional({
    type: [OrderFieldConfigDto],
    description: 'Campos extras de pedido exibidos no PDV e no checkout.',
  })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(ORDER_FIELD_KEYS.length)
  @ValidateNested({ each: true })
  @Type(() => OrderFieldConfigDto)
  orderFields?: OrderFieldConfigDto[];

  @ApiPropertyOptional({
    type: [MessageTemplateDto],
    description: 'Textos de comunicação sobrescritos pela loja.',
  })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(MESSAGE_TEMPLATE_KEYS.length)
  @ValidateNested({ each: true })
  @Type(() => MessageTemplateDto)
  messageTemplates?: MessageTemplateDto[];

  @ApiPropertyOptional({
    enum: INVENTORY_SOURCES,
    description:
      'Quem decide se há saldo: `product` (legado) ou `balance` (projeção + reservas). ' +
      'Trocar por aqui é o kill switch do cutover.',
  })
  @IsOptional()
  @IsIn(INVENTORY_SOURCES as unknown as string[])
  inventorySourceOfTruth?: (typeof INVENTORY_SOURCES)[number];
}
