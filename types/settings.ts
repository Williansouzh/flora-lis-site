/**
 * Tipos e constantes de configuração da loja compartilhados entre servidor e
 * cliente. O repositório (`lib/repositories/settings.repository.api.ts`) é
 * server-only — client components importam daqui.
 */

import type { BrandTone, MotionLevel } from './brand-tone'
import type {
  ButtonLoaderStyle,
  LoaderColorSource,
  LoaderSpeed,
  LoaderStyle,
  LoaderToggle,
  SkeletonTint,
} from './loading'
import type { MessageTemplate } from './message-templates'
import type { OrderFieldConfig } from './order-fields'

export type { BrandTone, MotionLevel }
export type PaymentGateway = 'none' | 'mercadopago'

/** Pares de fontes curados (título + texto). */
export const FONT_PRESETS = [
  'romantico',
  'elegante',
  'moderno',
  'classico',
  'contemporaneo',
  'editorial',
  'urbano',
] as const
export type FontPreset = (typeof FONT_PRESETS)[number]

export const FONT_PRESET_LABELS: Record<FontPreset, string> = {
  romantico: 'Romântico',
  elegante: 'Elegante',
  moderno: 'Moderno',
  classico: 'Clássico',
  contemporaneo: 'Contemporâneo',
  editorial: 'Editorial',
  urbano: 'Urbano',
}

/** Variáveis CSS de cada par (declaradas pelo next/font no layout raiz). */
/**
 * `headingWeight` existe porque nem toda família tem a face 300. Aplicar 300
 * numa fonte que não a possui faz o navegador SINTETIZAR o peso — e a síntese
 * reposiciona diacríticos, quebrando acentos ("Buquês" saía com o circunflexo
 * deslocado). Cada par declara o peso mais leve que a família realmente tem.
 */
export const FONT_PRESET_VARS: Record<
  FontPreset,
  { heading: string; body: string; headingWeight: number }
> = {
  // Par editorial padrão do sistema: display serifado leve + grotesca neutra.
  romantico: {
    heading: 'var(--font-garamond)',
    body: 'var(--font-inter)',
    // 400 e não 300: a Cormorant desenha diacríticos muito finos e altos, e no
    // corpo de display eles descolam da letra. Em português — denso em ê, ã, ç
    // — isso lê como fonte quebrada. 400 continua leve e resolve os acentos.
    headingWeight: 400,
  },
  elegante: {
    heading: 'var(--font-playfair)',
    body: 'var(--font-inter)',
    headingWeight: 400, // Playfair Display não tem 300
  },
  moderno: {
    heading: 'var(--font-montserrat)',
    body: 'var(--font-nunito)',
    headingWeight: 300, // grotesca: diacríticos sólidos mesmo no peso leve
  },
  classico: {
    heading: 'var(--font-lora)',
    body: 'var(--font-source-sans)',
    headingWeight: 400, // Lora não tem 300
  },
  /*
   * Os três pares abaixo entraram para o banner ter de onde escolher um par
   * PRÓPRIO (`heroFontPreset`) — com só quatro opções, o contraste entre o
   * título e o resto do site era sempre o mesmo.
   *
   * `contemporaneo` recombina famílias já vetadas aqui (a Lato estava
   * declarada no layout raiz sem nenhum par usando). Os outros dois trazem
   * famílias novas escolhidas pelo mesmo critério das atuais: diacríticos
   * ancorados e a face de peso leve REAL, sem síntese.
   */
  contemporaneo: {
    heading: 'var(--font-montserrat)',
    body: 'var(--font-lato)',
    headingWeight: 300,
  },
  editorial: {
    heading: 'var(--font-libre-baskerville)',
    body: 'var(--font-inter)',
    headingWeight: 400, // Libre Baskerville só tem 400 e 700
  },
  urbano: {
    heading: 'var(--font-oswald)',
    body: 'var(--font-inter)',
    headingWeight: 300, // condensada com face 300 real
  },
}

/** Estilo dos cantos dos cards/botões. */
export const CORNER_STYLES = ['romantico', 'suave', 'reto'] as const
export type CornerStyle = (typeof CORNER_STYLES)[number]

export const CORNER_STYLE_LABELS: Record<CornerStyle, string> = {
  romantico: 'Arredondado',
  suave: 'Suave',
  reto: 'Reto (editorial)',
}

/** Valor de --radius de cada estilo de canto. */
export const CORNER_STYLE_RADIUS: Record<CornerStyle, string> = {
  romantico: '1rem',
  suave: '0.5rem',
  reto: '0.125rem',
}

/** Layout do banner principal. */
export const HERO_STYLES = [
  'padrao',
  'padrao_invertido',
  'imersivo',
  'minimal',
  'lateral_duplo',
  'split_sangrado',
  'faixa_compacta',
  'moldura',
] as const
export type HeroStyle = (typeof HERO_STYLES)[number]

export const HERO_STYLE_LABELS: Record<HeroStyle, string> = {
  padrao: 'Padrão',
  padrao_invertido: 'Padrão invertido',
  imersivo: 'Imersivo',
  minimal: 'Minimal',
  lateral_duplo: 'Lateral duplo',
  split_sangrado: 'Split sangrado',
  faixa_compacta: 'Faixa compacta',
  moldura: 'Moldura sobre foto',
}

export const HERO_STYLE_HINTS: Record<HeroStyle, string> = {
  padrao: 'Texto à esquerda, foto à direita.',
  padrao_invertido: 'Foto à esquerda, texto à direita.',
  imersivo: 'Foto em tela cheia com texto centralizado por cima.',
  minimal: 'Só texto sobre a cor principal — sem foto.',
  lateral_duplo: 'Texto centralizado entre duas faixas laterais.',
  split_sangrado: 'Meio a meio, foto colada na borda e altura cheia.',
  faixa_compacta: 'Banner baixo — os produtos sobem para a primeira tela.',
  moldura: 'Foto sangrada com o texto dentro de uma moldura.',
}

/**
 * O hero é escuro E passa POR BAIXO da barra fixa? Só nesses dois casos o
 * cabeçalho transparente é legível: em qualquer outro layout o que está atrás
 * da barra é o fundo claro da página, e o texto creme sumiria.
 */
export const HERO_STYLE_UNDER_HEADER: Record<HeroStyle, boolean> = {
  padrao: false,
  padrao_invertido: false,
  imersivo: true,
  minimal: true,
  lateral_duplo: false,
  // Split sangrado tem metade clara: a barra transparente sumiria nela.
  split_sangrado: false,
  faixa_compacta: false,
  moldura: true,
}

/*
 * ─────────────── Alavancas finas do banner ───────────────
 *
 * Todas começam em `auto`/`herdar` de propósito. Cada layout do hero já tem um
 * alinhamento e uma altura naturais (o imersivo é centralizado e ocupa a tela;
 * o padrão é um bloco à esquerda), e uma loja salva antes destes campos não
 * escolheu nada. Um default concreto — `esquerda`, digamos — reescreveria o
 * banner de todas as lojas existentes na primeira vez que elas abrissem a tela.
 */

/** Alinhamento horizontal do texto do banner. */
export const HERO_ALIGNS = ['auto', 'esquerda', 'centro', 'direita'] as const
export type HeroAlign = (typeof HERO_ALIGNS)[number]

export const HERO_ALIGN_LABELS: Record<HeroAlign, string> = {
  auto: 'Padrão do layout',
  esquerda: 'À esquerda',
  centro: 'Centralizado',
  direita: 'À direita',
}

/**
 * Posição vertical do texto sobre a foto. Só muda alguma coisa nos layouts de
 * foto cheia (`imersivo`, `moldura`, `split_sangrado`) — nos demais o texto já
 * é um bloco em fluxo, e não há espaço sobrando para deslocá-lo.
 */
export const HERO_VERTICAL_ALIGNS = ['auto', 'topo', 'meio', 'base'] as const
export type HeroVerticalAlign = (typeof HERO_VERTICAL_ALIGNS)[number]

export const HERO_VERTICAL_ALIGN_LABELS: Record<HeroVerticalAlign, string> = {
  auto: 'Padrão do layout',
  topo: 'No topo',
  meio: 'No meio',
  base: 'Na base',
}

/** Altura do banner. `cheio` = ocupa a janela inteira. */
export const HERO_HEIGHTS = ['auto', 'compacto', 'medio', 'cheio'] as const
export type HeroHeight = (typeof HERO_HEIGHTS)[number]

export const HERO_HEIGHT_LABELS: Record<HeroHeight, string> = {
  auto: 'Padrão do layout',
  compacto: 'Compacta',
  medio: 'Média',
  cheio: 'Tela cheia',
}

/** Classe utilitária de altura mínima por opção (`auto` não emite nada). */
export const HERO_HEIGHT_CLASS: Record<HeroHeight, string> = {
  auto: '',
  compacto: 'min-h-[60vh]',
  medio: 'min-h-[80vh]',
  cheio: 'min-h-dvh',
}

/**
 * Véu escuro sobre a foto do banner. Era fixo em 35% de opacidade da imagem —
 * o que resolvia a legibilidade numa foto clara e apagava uma foto já escura,
 * sem a loja ter como corrigir.
 */
export const HERO_OVERLAYS = ['nenhum', 'leve', 'medio', 'forte'] as const
export type HeroOverlay = (typeof HERO_OVERLAYS)[number]

export const HERO_OVERLAY_LABELS: Record<HeroOverlay, string> = {
  nenhum: 'Sem véu',
  leve: 'Leve',
  medio: 'Médio',
  forte: 'Forte',
}

/** Opacidade da FOTO sob o véu. Quanto menor, mais escuro fica o banner. */
export const HERO_OVERLAY_OPACITY: Record<HeroOverlay, string> = {
  nenhum: '0.85',
  leve: '0.6',
  medio: '0.35',
  forte: '0.18',
}

/**
 * Par de fontes exclusivo do banner. `herdar` = usa o par do site — é o
 * comportamento histórico e continua sendo o default.
 */
export const HERO_FONT_PRESETS = [
  'herdar',
  'romantico',
  'elegante',
  'moderno',
  'classico',
  'contemporaneo',
  'editorial',
  'urbano',
] as const
export type HeroFontPreset = (typeof HERO_FONT_PRESETS)[number]

/*
 * Escrita por extenso, e não como `['herdar', ...FONT_PRESETS]`: sob `as
 * const`, o spread faz o TypeScript perder os literais dos itens espalhados —
 * `Exclude<HeroFontPreset, 'herdar'>` virava `never` e o mapa de fontes deixava
 * de ser indexável. O `satisfies` abaixo garante que as duas listas não se
 * separem em silêncio.
 */
const _heroFontPresetsCoverFontPresets = FONT_PRESETS satisfies readonly Exclude<
  HeroFontPreset,
  'herdar'
>[]
void _heroFontPresetsCoverFontPresets

export const HERO_FONT_PRESET_LABELS: Record<HeroFontPreset, string> = {
  herdar: 'Mesma do site',
  ...FONT_PRESET_LABELS,
}

/** Liga/desliga do grifo itálico nas últimas palavras do título. */
export const HERO_TITLE_ACCENTS = ['on', 'off'] as const
export type HeroTitleAccent = (typeof HERO_TITLE_ACCENTS)[number]

export const HERO_TITLE_ACCENT_LABELS: Record<HeroTitleAccent, string> = {
  on: 'Grifar o final',
  off: 'Título inteiro igual',
}

/** Exibe ou oculta o segundo botão do banner. */
export const HERO_SECONDARY_CTAS = ['on', 'off'] as const
export type HeroSecondaryCta = (typeof HERO_SECONDARY_CTAS)[number]

/*
 * Textos e destinos de fábrica dos botões do banner. Ficam aqui, e não
 * embutidos no componente, porque o painel precisa mostrá-los como placeholder
 * — o lojista tem de conseguir ver o que está no ar antes de trocar.
 */
export const HERO_CTA_DEFAULTS = {
  ctaLabel: 'Explorar coleção',
  ctaHref: '/produtos',
  secondaryLabel: 'Eventos & workshops',
  secondaryHref: '/eventos',
} as const

/**
 * Densidade da grade de produtos. String, e não número, porque TODO o
 * `StoreTheme` trafega como string: o sanitizador do BFF
 * (`app/api/admin/settings/route.ts`) descarta campos não-string e o schema do
 * Mongo guarda strings. Um único campo numérico exigiria um caminho paralelo
 * de validação só para ele.
 */
export const PRODUCT_GRID_COLUMNS = ['2', '3', '4'] as const
export type ProductGridColumns = (typeof PRODUCT_GRID_COLUMNS)[number]

export const PRODUCT_GRID_COLUMN_LABELS: Record<ProductGridColumns, string> = {
  '2': '2 colunas',
  '3': '3 colunas',
  '4': '4 colunas',
}

export const PRODUCT_GRID_COLUMN_HINTS: Record<ProductGridColumns, string> = {
  '2': 'Fotos grandes, catálogo curto.',
  '3': 'Equilíbrio entre foto e quantidade.',
  '4': 'Vitrine densa, para catálogos extensos.',
}

/** Posição do logo/nome no cabeçalho da loja. */
export const HEADER_LOGO_POSITIONS = ['left', 'center'] as const
export type HeaderLogoPosition = (typeof HEADER_LOGO_POSITIONS)[number]

export const HEADER_LOGO_POSITION_LABELS: Record<HeaderLogoPosition, string> = {
  left: 'Logo à esquerda',
  center: 'Logo centralizado',
}

/**
 * Fundo do cabeçalho no topo da home. `transparent` só vale sobre um hero
 * escuro — com hero claro a barra fica sólida de qualquer forma, senão o texto
 * creme sumiria no fundo creme.
 */
export const HEADER_STYLES = ['transparent', 'solid'] as const
export type HeaderStyle = (typeof HEADER_STYLES)[number]

export const HEADER_STYLE_LABELS: Record<HeaderStyle, string> = {
  transparent: 'Transparente sobre o banner',
  solid: 'Sempre sólido',
}

/** Acabamento dos cards de produto na vitrine. */
export const PRODUCT_CARD_STYLES = ['clean', 'border', 'shadow', 'editorial'] as const
export type ProductCardStyle = (typeof PRODUCT_CARD_STYLES)[number]

export const PRODUCT_CARD_STYLE_LABELS: Record<ProductCardStyle, string> = {
  clean: 'Limpo',
  border: 'Com moldura',
  shadow: 'Com sombra',
  editorial: 'Editorial',
}

export const PRODUCT_CARD_STYLE_HINTS: Record<ProductCardStyle, string> = {
  clean: 'Sem moldura: só foto e texto.',
  border: 'Contorno fino de 1px em volta do card.',
  shadow: 'Card elevado, que sobe no hover.',
  editorial: 'Linha superior de destaque e texto recuado.',
}

/** Respiro vertical das seções de conteúdo da home. */
export const CONTENT_DENSITIES = ['airy', 'balanced', 'compact'] as const
export type ContentDensity = (typeof CONTENT_DENSITIES)[number]

export const CONTENT_DENSITY_LABELS: Record<ContentDensity, string> = {
  airy: 'Aéreo',
  balanced: 'Equilibrado',
  compact: 'Compacto',
}

export const CONTENT_DENSITY_HINTS: Record<ContentDensity, string> = {
  airy: 'Espaçamento generoso, ritmo de revista.',
  balanced: 'O respiro padrão da vitrine.',
  compact: 'Seções mais próximas, catálogo denso.',
}

/** Proporção (aspect-ratio) das fotos de produto na vitrine. */
export const PRODUCT_IMAGE_RATIOS = [
  'square',
  'portrait45',
  'portrait34',
  'landscape',
] as const
export type ProductImageRatio = (typeof PRODUCT_IMAGE_RATIOS)[number]

export const PRODUCT_IMAGE_RATIO_LABELS: Record<ProductImageRatio, string> = {
  square: '1:1 quadrada',
  portrait45: '4:5 vertical',
  portrait34: '3:4 retrato',
  landscape: '16:9 paisagem',
}

export const PRODUCT_IMAGE_RATIO_HINTS: Record<ProductImageRatio, string> = {
  square: 'Equilibrada, boa para composições variadas.',
  portrait45: 'Vertical editorial — ideal para buquês.',
  portrait34: 'Retrato clássico, um pouco mais alto.',
  landscape: 'Paisagem, destaca arranjos largos.',
}

/** `aspect-ratio` CSS de cada opção — usado no wireframe do painel. */
export const PRODUCT_IMAGE_RATIO_CSS: Record<ProductImageRatio, string> = {
  square: '1 / 1',
  portrait45: '4 / 5',
  portrait34: '3 / 4',
  landscape: '16 / 9',
}

/** Comportamento do cabeçalho ao rolar. */
export const STICKY_HEADER_MODES = ['on', 'off'] as const
export type StickyHeaderMode = (typeof STICKY_HEADER_MODES)[number]

export const STICKY_HEADER_LABELS: Record<StickyHeaderMode, string> = {
  on: 'Fixo no topo',
  off: 'Rola com a página',
}

export const STICKY_HEADER_HINTS: Record<StickyHeaderMode, string> = {
  on: 'A barra acompanha a rolagem e ganha fundo com desfoque.',
  off: 'A barra fica no topo e some conforme a página desce.',
}

/** Interação ao passar o mouse/tocar num card de produto. */
export const CARD_HOVERS = ['zoom', 'swap', 'overlay', 'none'] as const
export type CardHover = (typeof CARD_HOVERS)[number]

export const CARD_HOVER_LABELS: Record<CardHover, string> = {
  zoom: 'Zoom suave',
  swap: 'Troca de foto',
  overlay: 'Sobreposição',
  none: 'Sem efeito',
}

export const CARD_HOVER_HINTS: Record<CardHover, string> = {
  zoom: 'A foto amplia de leve ao passar o mouse.',
  swap: 'Revela a 2ª foto do produto (cai no zoom se não houver).',
  overlay: 'Escurece a foto e mostra “Ver detalhes”.',
  none: 'Card estático, sem reação ao mouse.',
}

/** Apresentação da seção "Momentos" (histórias de clientes) na home. */
export const STORIES_LAYOUTS = ['carousel', 'marquee'] as const
export type StoriesLayout = (typeof STORIES_LAYOUTS)[number]

export const STORIES_LAYOUT_LABELS: Record<StoriesLayout, string> = {
  carousel: 'Carrossel',
  marquee: 'Esteira contínua',
}

export const STORIES_LAYOUT_HINTS: Record<StoriesLayout, string> = {
  carousel: 'Rolagem manual com setas — o visitante controla.',
  marquee: 'Fluxo contínuo e lento; pausa ao passar o mouse.',
}

/** Apresentação da seção "Coleções" na home. */
export const COLLECTIONS_LAYOUTS = ['grid', 'accordion'] as const
export type CollectionsLayout = (typeof COLLECTIONS_LAYOUTS)[number]

export const COLLECTIONS_LAYOUT_LABELS: Record<CollectionsLayout, string> = {
  grid: 'Grade',
  accordion: 'Sanfona',
}

export const COLLECTIONS_LAYOUT_HINTS: Record<CollectionsLayout, string> = {
  grid: 'Três colunas iguais, lado a lado.',
  accordion: 'A coluna sob o mouse expande; as outras recuam.',
}

/** Identidade visual da loja (SaaS multi-tenant). */
export interface StoreTheme {
  primaryColor: string
  accentColor: string
  backgroundColor: string
  logoUrl: string
  tagline: string
  heroTitle: string
  heroSubtitle: string
  heroImage: string
  /**
   * Olho-de-seção do banner (a linha curta acima do título). Vazio = usa a
   * frase da loja; sem ela, o banner simplesmente não mostra a linha. Antes
   * era fixo em "Floricultura artesanal" no componente — o que fazia TODA
   * loja da plataforma, de qualquer segmento, escrever a mesma coisa.
   */
  heroEyebrow: string
  /** Texto do botão principal do banner. Vazio = "Explorar coleção". */
  heroCtaLabel: string
  /** Destino do botão principal. Vazio = "/produtos". */
  heroCtaHref: string
  /** Exibe o segundo botão do banner. */
  heroSecondaryCta: HeroSecondaryCta
  /** Texto do segundo botão. Vazio = "Eventos & workshops". */
  heroSecondaryCtaLabel: string
  /** Destino do segundo botão. Vazio = "/eventos". */
  heroSecondaryCtaHref: string
  instagramUrl: string
  facebookUrl: string
  fontPreset: FontPreset
  cornerStyle: CornerStyle
  heroStyle: HeroStyle
  /** Alinhamento horizontal do texto do banner. */
  heroAlign: HeroAlign
  /** Posição vertical do texto sobre a foto do banner. */
  heroVerticalAlign: HeroVerticalAlign
  /** Altura do banner. */
  heroHeight: HeroHeight
  /** Intensidade do véu escuro sobre a foto do banner. */
  heroOverlay: HeroOverlay
  /** Par de fontes exclusivo do banner (`herdar` = o par do site). */
  heroFontPreset: HeroFontPreset
  /** Grifo itálico nas duas últimas palavras do título. */
  heroTitleAccent: HeroTitleAccent
  announcementText: string
  faviconUrl: string
  footerHours: string
  footerAddress: string
  /** Cor de fundo da faixa de anúncio (hex). Vazio = usa a cor principal. */
  announcementBg: string
  /** Frase da seção "manifesto" da home. Vazio = texto padrão do template. */
  manifestoText: string
  /** Título da chamada final (CTA) da home. Vazio = padrão. */
  ctaTitle: string
  /** Subtítulo da chamada final (CTA) da home. Vazio = padrão. */
  ctaSubtitle: string
  // ——— Alavancas de layout da vitrine ———
  /** Colunas da grade de produtos no desktop. */
  productGridColumns: ProductGridColumns
  /** Alinhamento do logo/nome no cabeçalho. */
  headerLogoPosition: HeaderLogoPosition
  /** Fundo do cabeçalho no topo da home (sobre hero escuro). */
  headerStyle: HeaderStyle
  /** Acabamento dos cards de produto. */
  productCardStyle: ProductCardStyle
  /** Respiro vertical das seções de conteúdo da home. */
  contentDensity: ContentDensity
  /** Proporção das fotos de produto na vitrine. */
  productImageRatio: ProductImageRatio
  /** Cabeçalho fixo ao rolar (`on`) ou em fluxo normal (`off`). */
  stickyHeader: StickyHeaderMode
  /** Interação do card de produto ao hover. */
  cardHover: CardHover
  /** Apresentação da seção "Momentos" (carrossel × esteira). */
  storiesLayout: StoriesLayout
  /** Apresentação da seção "Coleções" (grade × sanfona). */
  collectionsLayout: CollectionsLayout
  /** Imagens personalizadas dos três cards da seção Coleções. */
  collectionImages: string[]
  /** Imagens personalizadas dos cinco cards da seção Momentos. */
  storyImages: string[]
  // ——— Tom da marca (personalização por segmento) ———
  /**
   * Tom escolhido pela loja. Vazio = nenhum (a loja nunca abriu a seção). Além
   * do visual, decide os textos padrão da biblioteca de mensagens e as
   * sugestões de campos extras — ver `types/brand-tone.ts`.
   */
  brandTone: BrandTone | ''
  /** Intensidade das animações da vitrine. */
  motion: MotionLevel
  // ——— Carregamento e transições (ver `types/loading.ts`) ———
  /** Desenho do loader principal (página e seções). */
  loaderStyle: LoaderStyle
  /** De onde sai a cor do loader. */
  loaderColor: LoaderColorSource
  /** Cor do loader quando `loaderColor === 'custom'` (hex). */
  loaderColorCustom: string
  /** Frase exibida sob o loader de página. Vazio = texto padrão. */
  loaderText: string
  /** Exibe (ou não) a frase — há lojista que prefere loader silencioso. */
  loaderTextEnabled: LoaderToggle
  /** Ritmo do ciclo de animação. */
  loaderSpeed: LoaderSpeed
  /** Mostra skeletons no lugar de spinner ao carregar listas. */
  skeletonEnabled: LoaderToggle
  /** De qual cor da loja o skeleton é derivado. */
  skeletonTint: SkeletonTint
  /** Cor do skeleton quando `skeletonTint === 'custom'` (hex). */
  skeletonColorCustom: string
  /** Loader dentro dos botões durante o envio. */
  buttonLoaderStyle: ButtonLoaderStyle
  /** Loader entre páginas da vitrine. */
  pageLoaderEnabled: LoaderToggle
}

/**
 * Defaults das alavancas de layout. Existem porque lojas salvas ANTES destes
 * campos não os têm no documento: o valor ausente precisa cair no
 * comportamento histórico, não em `undefined` (mesma ideia do
 * `mergeHomeSections`, aplicada a campos escalares).
 */
export const LAYOUT_DEFAULTS = {
  // Banner: tudo em `auto`/`herdar`/`on` — ver o comentário sobre por que
  // nenhuma destas nasce com um valor concreto, junto dos enums.
  heroAlign: 'auto',
  heroVerticalAlign: 'auto',
  heroHeight: 'auto',
  heroOverlay: 'medio',
  heroFontPreset: 'herdar',
  heroTitleAccent: 'on',
  heroSecondaryCta: 'on',
  productGridColumns: '3',
  headerLogoPosition: 'left',
  headerStyle: 'transparent',
  productCardStyle: 'clean',
  contentDensity: 'balanced',
  productImageRatio: 'portrait45',
  stickyHeader: 'on',
  cardHover: 'zoom',
  storiesLayout: 'carousel',
  collectionsLayout: 'grid',
  // `full` e não `subtle`: é o comportamento que toda loja já tinha antes da
  // alavanca existir. Quem quiser menos movimento escolhe — quem não abriu a
  // tela não pode ver o site mudar sozinho.
  motion: 'full',
} as const satisfies Pick<
  StoreTheme,
  | 'heroAlign'
  | 'heroVerticalAlign'
  | 'heroHeight'
  | 'heroOverlay'
  | 'heroFontPreset'
  | 'heroTitleAccent'
  | 'heroSecondaryCta'
  | 'productGridColumns'
  | 'headerLogoPosition'
  | 'headerStyle'
  | 'productCardStyle'
  | 'contentDensity'
  | 'productImageRatio'
  | 'stickyHeader'
  | 'cardHover'
  | 'storiesLayout'
  | 'collectionsLayout'
  | 'motion'
>

/**
 * Lê uma alavanca de layout do tema salvo, caindo no default histórico.
 *
 * O retorno é `StoreTheme[K]` — a união inteira —, e não o tipo LITERAL do
 * default. Com o literal, `const x: HeroFontPreset = layoutValue(t, 'heroFontPreset')`
 * era estreitado na atribuição para `'herdar'`, e o `x !== 'herdar'` seguinte
 * virava `never` sem nenhum erro no ponto onde o engano acontece.
 */
export function layoutValue<K extends keyof typeof LAYOUT_DEFAULTS>(
  theme: Partial<StoreTheme> | undefined,
  key: K,
): StoreTheme[K] {
  const value = theme?.[key]
  return (value || LAYOUT_DEFAULTS[key]) as StoreTheme[K]
}

/**
 * Completa as alavancas de layout ausentes OU vazias. Vazio importa: um tema
 * salvo antes destes campos serializa `''`, e `''` sobrescreveria o default num
 * spread simples — deixando a vitrine sem grade e sem estilo de card.
 */
export function withLayoutDefaults<T extends Partial<StoreTheme>>(
  theme: T,
): T & Pick<StoreTheme, keyof typeof LAYOUT_DEFAULTS> {
  return {
    ...theme,
    heroAlign: layoutValue(theme, 'heroAlign'),
    heroVerticalAlign: layoutValue(theme, 'heroVerticalAlign'),
    heroHeight: layoutValue(theme, 'heroHeight'),
    heroOverlay: layoutValue(theme, 'heroOverlay'),
    heroFontPreset: layoutValue(theme, 'heroFontPreset'),
    heroTitleAccent: layoutValue(theme, 'heroTitleAccent'),
    heroSecondaryCta: layoutValue(theme, 'heroSecondaryCta'),
    productGridColumns: layoutValue(theme, 'productGridColumns'),
    headerLogoPosition: layoutValue(theme, 'headerLogoPosition'),
    headerStyle: layoutValue(theme, 'headerStyle'),
    productCardStyle: layoutValue(theme, 'productCardStyle'),
    contentDensity: layoutValue(theme, 'contentDensity'),
    productImageRatio: layoutValue(theme, 'productImageRatio'),
    stickyHeader: layoutValue(theme, 'stickyHeader'),
    cardHover: layoutValue(theme, 'cardHover'),
    storiesLayout: layoutValue(theme, 'storiesLayout'),
    collectionsLayout: layoutValue(theme, 'collectionsLayout'),
    motion: layoutValue(theme, 'motion'),
  }
}

/**
 * Pacotes visuais curados (paleta + fontes + cantos + hero + textos-semente).
 *
 * São o mecanismo que impede que lojas nasçam idênticas: no onboarding a loja
 * escolhe um preset e o bundle é PERSISTIDO no documento dela — o default do
 * schema deixa de "vencer em silêncio" para todo mundo. Cada preset é
 * deliberadamente distinto dos demais (paleta, tom e layout).
 */
export const THEME_PRESETS = [
  'editorial',
  'romantico',
  'botanico',
  'moderno',
  'vibrante',
] as const
export type ThemePreset = (typeof THEME_PRESETS)[number]

/** Campos do tema que um preset define (o resto — logo, redes — é da loja). */
export type ThemePresetBundle = Pick<
  StoreTheme,
  | 'primaryColor'
  | 'accentColor'
  | 'backgroundColor'
  | 'fontPreset'
  | 'cornerStyle'
  | 'heroStyle'
  | 'productGridColumns'
  | 'headerLogoPosition'
  | 'headerStyle'
  | 'productCardStyle'
  | 'contentDensity'
>

export interface ThemePresetDefinition {
  id: ThemePreset
  label: string
  /** Uma linha que descreve a "cara" do preset (mostrada no card). */
  description: string
  bundle: ThemePresetBundle
  /** Textos iniciais editáveis — evitam que o hero nasça vazio/igual. */
  seed: { heroTitle: string; heroSubtitle: string; tagline: string }
  // ——— Template completo (galeria "Templates prontos" em Aparência) ———
  /**
   * Foto de hero embutida. Placeholder SVG on-brand em `public/templates/`,
   * SUBSTITUÍVEL: a loja troca pela própria foto (ou por um .jpg colocado no
   * mesmo caminho). Aplicar o template escreve isto em `theme.heroImage`.
   */
  heroImage: string
  /** Conteúdo editorial completo que o template aplica (além do estilo). */
  content: {
    manifestoText: string
    ctaTitle: string
    ctaSubtitle: string
    announcementText: string
  }
  /** Seções da home habilitadas, na ordem; as demais entram desativadas. */
  homeSections: HomeSectionKey[]
}

export const THEME_PRESET_DEFINITIONS: Record<ThemePreset, ThemePresetDefinition> = {
  // Default histórico do sistema (marca Flora & Lis): pergaminho/vinho/dourado.
  editorial: {
    id: 'editorial',
    label: 'Editorial',
    description: 'Sofisticada e atemporal, como uma revista de decoração.',
    bundle: {
      primaryColor: '#5c1a2a',
      accentColor: '#b8956a',
      backgroundColor: '#f3ede4',
      fontPreset: 'romantico',
      cornerStyle: 'reto',
      heroStyle: 'imersivo',
      productGridColumns: '3',
      headerLogoPosition: 'center',
      headerStyle: 'transparent',
      productCardStyle: 'editorial',
      contentDensity: 'airy',
    },
    seed: {
      heroTitle: 'Flores que contam histórias',
      heroSubtitle: 'Arranjos autorais para os seus momentos especiais',
      tagline: 'Floricultura & atelier',
    },
    heroImage: '/templates/editorial/hero.svg',
    content: {
      manifestoText:
        'Cada arranjo nasce como uma composição autoral, pensada nos detalhes para durar na memória.',
      ctaTitle: 'Vamos criar algo memorável?',
      ctaSubtitle: 'Conte o seu momento e receba uma proposta feita à mão.',
      announcementText: 'Novos arranjos autorais toda semana.',
    },
    homeSections: [
      'hero',
      'manifesto',
      'collections',
      'featured',
      'process',
      'stories',
      'testimonials',
      'cta',
    ],
  },
  romantico: {
    id: 'romantico',
    label: 'Romântico',
    description: 'Delicada e afetuosa, perfeita para casamentos e presentes.',
    bundle: {
      primaryColor: '#8a3a4a',
      accentColor: '#c67b6a',
      backgroundColor: '#faf1ec',
      fontPreset: 'elegante',
      cornerStyle: 'romantico',
      heroStyle: 'padrao',
      productGridColumns: '2',
      headerLogoPosition: 'center',
      headerStyle: 'solid',
      productCardStyle: 'shadow',
      contentDensity: 'balanced',
    },
    seed: {
      heroTitle: 'Feito com amor, entregue com carinho',
      heroSubtitle: 'Buquês e arranjos para celebrar quem você ama',
      tagline: 'Flores & afeto',
    },
    heroImage: '/templates/romantico/hero.svg',
    content: {
      manifestoText:
        'Feito à mão, com o cuidado de quem entende que flores dizem o que as palavras não alcançam.',
      ctaTitle: 'Celebre quem você ama',
      ctaSubtitle: 'Buquês e arranjos para pedidos, casamentos e datas especiais.',
      announcementText: 'Frete grátis nos buquês acima de R$ 150 🌸',
    },
    homeSections: [
      'hero',
      'featured',
      'manifesto',
      'collections',
      'testimonials',
      'events',
      'cta',
    ],
  },
  botanico: {
    id: 'botanico',
    label: 'Botânico',
    description: 'Natural e orgânica, com plantas e tons de verde.',
    bundle: {
      primaryColor: '#3f4a34',
      accentColor: '#a9843f',
      backgroundColor: '#f4f2ea',
      fontPreset: 'classico',
      cornerStyle: 'suave',
      heroStyle: 'lateral_duplo',
      productGridColumns: '3',
      headerLogoPosition: 'left',
      headerStyle: 'solid',
      productCardStyle: 'border',
      contentDensity: 'balanced',
    },
    seed: {
      heroTitle: 'A natureza mais perto de você',
      heroSubtitle: 'Plantas e arranjos que trazem vida para os ambientes',
      tagline: 'Flores & plantas',
    },
    heroImage: '/templates/botanico/hero.svg',
    content: {
      manifestoText:
        'Plantas e flores que trazem a natureza para dentro de casa, com origem e cuidado.',
      ctaTitle: 'Leve a natureza para o seu espaço',
      ctaSubtitle:
        'Arranjos e plantas selecionados, entregues com carinho na sua cidade.',
      announcementText: 'Coleção de plantas de interior chegando 🌿',
    },
    homeSections: [
      'hero',
      'manifesto',
      'collections',
      'process',
      'stories',
      'featured',
      'cta',
    ],
  },
  moderno: {
    id: 'moderno',
    label: 'Moderno',
    description: 'Clean e urbana, com contraste forte e cantos suaves.',
    bundle: {
      primaryColor: '#2b2b2f',
      accentColor: '#e0684f',
      backgroundColor: '#f7f7f6',
      fontPreset: 'moderno',
      cornerStyle: 'suave',
      heroStyle: 'padrao_invertido',
      productGridColumns: '4',
      headerLogoPosition: 'left',
      headerStyle: 'solid',
      productCardStyle: 'clean',
      contentDensity: 'compact',
    },
    seed: {
      heroTitle: 'Flores para a vida moderna',
      heroSubtitle: 'Design floral com entrega rápida na sua cidade',
      tagline: 'Estúdio floral',
    },
    heroImage: '/templates/moderno/hero.svg',
    content: {
      manifestoText:
        'Design floral direto ao ponto: seleção enxuta, entrega rápida, zero complicação.',
      ctaTitle: 'Flores na sua porta, sem complicação',
      ctaSubtitle: 'Escolha, finalize e receba no mesmo dia.',
      announcementText: 'Entrega no mesmo dia para pedidos até 16h ⚡',
    },
    homeSections: ['hero', 'featured', 'collections', 'stats', 'dailyPick', 'cta'],
  },
  vibrante: {
    id: 'vibrante',
    label: 'Vibrante',
    description: 'Jovem e festiva, com cores quentes e alegres.',
    bundle: {
      primaryColor: '#a3235f',
      accentColor: '#e8a13a',
      backgroundColor: '#fbf4ea',
      fontPreset: 'moderno',
      cornerStyle: 'romantico',
      heroStyle: 'imersivo',
      productGridColumns: '4',
      headerLogoPosition: 'left',
      headerStyle: 'transparent',
      productCardStyle: 'shadow',
      contentDensity: 'compact',
    },
    seed: {
      heroTitle: 'Cores que alegram o dia',
      heroSubtitle: 'Arranjos vibrantes para presentear e comemorar',
      tagline: 'Flores & festa',
    },
    heroImage: '/templates/vibrante/hero.svg',
    content: {
      manifestoText:
        'Cor, alegria e energia em cada arranjo — para transformar qualquer dia em comemoração.',
      ctaTitle: 'Bora comemorar?',
      ctaSubtitle: 'Arranjos vibrantes para presentear, decorar e festejar.',
      announcementText: 'Promo da semana: buquês festivos com 15% 🎉',
    },
    homeSections: [
      'hero',
      'dailyPick',
      'featured',
      'collections',
      'stats',
      'testimonials',
      'events',
      'cta',
    ],
  },
}

/**
 * "Estilo" de um tema = os campos VISUAIS do StoreTheme (cores/fonte/cantos/
 * hero/faixa), sem o conteúdo (logo, textos, hero image). É o que um preset ou
 * um tema salvo aplica; o conteúdo da loja fica intacto.
 */
export const THEME_STYLE_KEYS = [
  'primaryColor',
  'accentColor',
  'backgroundColor',
  'fontPreset',
  'cornerStyle',
  'heroStyle',
  // As seis abaixo são LOOK do banner, então viajam no tema salvo. Os textos
  // (olho-de-seção, rótulos dos botões) NÃO entram: reaplicar um tema não pode
  // reescrever o que a loja escreveu — mesma regra que já vale para brandTone.
  'heroAlign',
  'heroVerticalAlign',
  'heroHeight',
  'heroOverlay',
  'heroFontPreset',
  'heroTitleAccent',
  'announcementBg',
  'productGridColumns',
  'headerLogoPosition',
  'headerStyle',
  'productCardStyle',
  'contentDensity',
  'productImageRatio',
  'stickyHeader',
  'cardHover',
  'storiesLayout',
  'collectionsLayout',
  // `motion` entra no estilo salvo; `brandTone`, não. Um tema salvo é um
  // LOOK — reaplicá-lo não pode reescrever em silêncio os textos de
  // comunicação e as sugestões de campo, que são consequência do tom.
  'motion',
] as const
export type ThemeStyleKey = (typeof THEME_STYLE_KEYS)[number]
export type ThemeStyle = Pick<StoreTheme, ThemeStyleKey>

/** Extrai só o estilo de um tema completo (para salvar/comparar). */
export function themeStyleOf(theme: Partial<StoreTheme>): ThemeStyle {
  return {
    primaryColor: theme.primaryColor ?? '',
    accentColor: theme.accentColor ?? '',
    backgroundColor: theme.backgroundColor ?? '',
    fontPreset: theme.fontPreset ?? 'romantico',
    cornerStyle: theme.cornerStyle ?? 'reto',
    heroStyle: theme.heroStyle ?? 'imersivo',
    announcementBg: theme.announcementBg ?? '',
    heroAlign: layoutValue(theme, 'heroAlign'),
    heroVerticalAlign: layoutValue(theme, 'heroVerticalAlign'),
    heroHeight: layoutValue(theme, 'heroHeight'),
    heroOverlay: layoutValue(theme, 'heroOverlay'),
    heroFontPreset: layoutValue(theme, 'heroFontPreset'),
    heroTitleAccent: layoutValue(theme, 'heroTitleAccent'),
    productGridColumns: layoutValue(theme, 'productGridColumns'),
    headerLogoPosition: layoutValue(theme, 'headerLogoPosition'),
    headerStyle: layoutValue(theme, 'headerStyle'),
    productCardStyle: layoutValue(theme, 'productCardStyle'),
    contentDensity: layoutValue(theme, 'contentDensity'),
    productImageRatio: layoutValue(theme, 'productImageRatio'),
    stickyHeader: layoutValue(theme, 'stickyHeader'),
    cardHover: layoutValue(theme, 'cardHover'),
    storiesLayout: layoutValue(theme, 'storiesLayout'),
    collectionsLayout: layoutValue(theme, 'collectionsLayout'),
    motion: layoutValue(theme, 'motion'),
  }
}

/** Tema salvo pela loja (galeria "Meus temas" em Aparência). */
export interface SavedTheme {
  id: string
  name: string
  style: ThemeStyle
}

/*
 * Perfil da loja coletado na fase de descoberta do onboarding. As respostas
 * NÃO ficam só guardadas: acionam preset, seções da home e contato.
 *
 * A definição vive em `types/store-personality.ts` — ver lá o porquê (bundle
 * da vitrine). Reexportado aqui para quem já importava deste módulo.
 */
export {
  STORE_PERSONALITIES,
  STORE_PERSONALITY_LABELS,
  type StorePersonality,
} from './store-personality'
import type { StorePersonality } from './store-personality'

/** Cada personalidade pré-seleciona um preset (a loja pode trocar depois). */
export const PERSONALITY_TO_PRESET: Record<StorePersonality, ThemePreset> = {
  romantica: 'romantico',
  sofisticada: 'editorial',
  natural: 'botanico',
  moderna: 'moderno',
  vibrante: 'vibrante',
}

export const STORE_OCCASIONS = [
  'diaADia',
  'casamentos',
  'presentes',
  'corporativo',
] as const
export type StoreOccasion = (typeof STORE_OCCASIONS)[number]

export const STORE_OCCASION_LABELS: Record<StoreOccasion, string> = {
  diaADia: 'Buquês do dia a dia',
  casamentos: 'Casamentos e eventos',
  presentes: 'Presentes e datas comemorativas',
  corporativo: 'Corporativo e assinaturas',
}

export const STORE_GOALS = ['venderEntregar', 'vitrineWhatsapp', 'agendaEventos'] as const
export type StoreGoal = (typeof STORE_GOALS)[number]

export const STORE_GOAL_LABELS: Record<StoreGoal, string> = {
  venderEntregar: 'Vender e entregar online',
  vitrineWhatsapp: 'Ser vitrine e fechar no WhatsApp',
  agendaEventos: 'Divulgar agenda de eventos',
}

export interface StoreProfile {
  personality?: StorePersonality
  occasions?: StoreOccasion[]
  goal?: StoreGoal
  /** Região/cidade de atendimento (texto livre, alimenta o rodapé). */
  region?: string
}

/**
 * Ordem PADRÃO das seções da home. Chaves novas podem ser acrescentadas ao fim
 * desta lista sem migração: `mergeHomeSections` completa a configuração já
 * salva de cada loja com o que estiver faltando (ver abaixo).
 */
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
] as const
export type HomeSectionKey = (typeof HOME_SECTION_KEYS)[number]

export const HOME_SECTION_LABELS: Record<HomeSectionKey, string> = {
  hero: 'Banner principal',
  dailyPick: 'Arranjo do dia',
  manifesto: 'Frase de marca',
  collections: 'Coleções',
  stats: 'Números da loja',
  featured: 'Produtos em destaque',
  process: 'Como fazemos',
  stories: 'Stories',
  events: 'Eventos e workshops',
  testimonials: 'Depoimentos',
  cta: 'Chamada final',
}

/**
 * Reconcilia a configuração salva pela loja com a lista atual de seções:
 * preserva ordem e visibilidade do que já existe, descarta chaves removidas do
 * produto e acrescenta (habilitadas, na posição padrão) as que surgiram depois.
 *
 * Sem isto, lançar uma seção nova ou zeraria a personalização de todas as lojas
 * ou deixaria a seção invisível para sempre em quem já tinha salvo a ordem.
 */
export function mergeHomeSections(saved?: HomeSection[]): HomeSection[] {
  if (!saved?.length) {
    return HOME_SECTION_KEYS.map((key) => ({ key, enabled: true }))
  }

  const known = new Set<string>(HOME_SECTION_KEYS)
  const kept = saved.filter((s) => known.has(s.key))
  const present = new Set(kept.map((s) => s.key))

  const merged = [...kept]
  // Insere cada chave nova na posição que ela ocupa na ordem padrão.
  HOME_SECTION_KEYS.forEach((key, defaultIndex) => {
    if (present.has(key)) return
    const insertAt = Math.min(defaultIndex, merged.length)
    merged.splice(insertAt, 0, { key, enabled: true })
  })
  return merged
}

export interface HomeSection {
  key: HomeSectionKey
  enabled: boolean
}

/**
 * Deriva a visibilidade das seções da home a partir do perfil da loja. Hoje só
 * "Eventos e workshops" é condicional (não faz sentido para quem não trabalha
 * com casamentos/corporativo nem divulga agenda); as demais nascem ligadas.
 */
export function homeSectionsForProfile(profile?: StoreProfile): HomeSection[] {
  const occasions = new Set(profile?.occasions ?? [])
  const showEvents =
    occasions.has('casamentos') ||
    occasions.has('corporativo') ||
    profile?.goal === 'agendaEventos'
  return HOME_SECTION_KEYS.map((key) => ({
    key,
    enabled: key === 'events' ? showEvents : true,
  }))
}

// ——— Aplicação de um TEMPLATE completo (galeria em Aparência) ———

/** Campos do StoreTheme que aplicar um template completo sobrescreve. */
export type TemplateThemePatch = ThemePresetBundle &
  Pick<
    StoreTheme,
    | 'heroTitle'
    | 'heroSubtitle'
    | 'tagline'
    | 'heroImage'
    | 'manifestoText'
    | 'ctaTitle'
    | 'ctaSubtitle'
    | 'announcementText'
  >

/**
 * Patch de tema de um template: estilo (bundle) + hero + textos-semente +
 * conteúdo editorial + a foto embutida. NÃO toca em logo, favicon, redes,
 * contato ou cores da faixa — o que é identidade própria da loja.
 */
export function templateThemePatch(id: ThemePreset): TemplateThemePatch {
  const t = THEME_PRESET_DEFINITIONS[id]
  return {
    ...t.bundle,
    heroTitle: t.seed.heroTitle,
    heroSubtitle: t.seed.heroSubtitle,
    tagline: t.seed.tagline,
    heroImage: t.heroImage,
    manifestoText: t.content.manifestoText,
    ctaTitle: t.content.ctaTitle,
    ctaSubtitle: t.content.ctaSubtitle,
    announcementText: t.content.announcementText,
  }
}

/** Layout de seções de um template: as listadas ligadas (na ordem), o resto desligado. */
export function templateHomeSections(id: ThemePreset): HomeSection[] {
  const enabled = THEME_PRESET_DEFINITIONS[id].homeSections
  const enabledSet = new Set<string>(enabled)
  return [
    ...enabled.map((key) => ({ key, enabled: true })),
    ...HOME_SECTION_KEYS.filter((key) => !enabledSet.has(key)).map((key) => ({
      key,
      enabled: false,
    })),
  ]
}

export interface AppSettings {
  giftCardPrice: number
  deliveryFee?: number
  alertEmails?: string
  paymentGateway?: PaymentGateway
  mercadoPagoOfflineFallbackEnabled?: boolean
  /** Chave Pix DA LOJA — vazia = loja ainda não configurou o recebimento. */
  pixKey?: string
  pixReceiverName?: string
  pixCity?: string
  whatsappNumber?: string
  deliveryTimeCutoffHour?: number
  /** Produto destacado como "arranjo do dia" (vazio = seção oculta). */
  dailyPickProductId?: string
  theme?: StoreTheme
  homeSections?: HomeSection[]
  /** Temas salvos pela loja para reaplicar depois. */
  savedThemes?: SavedTheme[]
  /**
   * Campos extras de pedido ligados pela loja (PDV + checkout). Ausente = a
   * loja nunca configurou: todos desligados, o formulário de sempre.
   */
  orderFields?: OrderFieldConfig[]
  /**
   * Textos de comunicação sobrescritos pela loja. O que não estiver aqui cai
   * no pacote do tom da marca — ver `types/message-templates.ts`.
   */
  messageTemplates?: MessageTemplate[]
}

/** Indica a credencial configurada sem transportar o segredo ao navegador. */
export interface AdminAppSettings extends AppSettings {
  mercadoPagoAccessTokenConfigured?: boolean
  /** Somente em payload de escrita; nunca é devolvido pela API. */
  mercadoPagoAccessToken?: string
}
