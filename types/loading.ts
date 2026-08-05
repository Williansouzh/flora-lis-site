/**
 * Carregamento e transições — como a loja se comporta ENQUANTO espera.
 *
 * Toda a configuração vira CSS custom properties + `data-*` no contêiner da
 * vitrine (`app/(site)/layout.tsx`), e as animações vivem em `globals.css`.
 * Nenhum loader é animado por JavaScript: um spinner que roda na thread
 * principal justamente quando ela está ocupada é o pior lugar possível para
 * gastar JS — e o orçamento de bundle da vitrine é medido separado do painel.
 *
 * Todo campo é string porque todo o `StoreTheme` é string: o sanitizador do
 * BFF descarta não-strings, e um booleano exigiria um caminho de validação
 * paralelo só para ele. Daí `'on' | 'off'` no lugar de `boolean`.
 */
import type { StoreTheme } from './settings'

/** Desenho do loader principal (página e seções). */
export const LOADER_STYLES = [
  'petala',
  'floral',
  'pulso',
  'linha',
  'ponto',
  'shimmer',
] as const
export type LoaderStyle = (typeof LOADER_STYLES)[number]

export const LOADER_STYLE_LABELS: Record<LoaderStyle, string> = {
  petala: 'Pétala',
  floral: 'Botão floral',
  pulso: 'Pulso',
  linha: 'Linha',
  ponto: 'Ponto',
  shimmer: 'Shimmer',
}

export const LOADER_STYLE_HINTS: Record<LoaderStyle, string> = {
  petala: 'Três pétalas finas girando devagar.',
  floral: 'Uma flor que se desenha traço a traço.',
  pulso: 'Círculo que respira — discreto e neutro.',
  linha: 'Filete horizontal que percorre a largura.',
  ponto: 'Um único ponto pulsando. O mais sóbrio.',
  shimmer: 'Faixa de luz deslizando sobre a barra.',
}

/** De onde sai a cor do loader. */
export const LOADER_COLOR_SOURCES = ['primary', 'accent', 'custom'] as const
export type LoaderColorSource = (typeof LOADER_COLOR_SOURCES)[number]

export const LOADER_COLOR_SOURCE_LABELS: Record<LoaderColorSource, string> = {
  primary: 'Cor principal',
  accent: 'Cor de destaque',
  custom: 'Cor personalizada',
}

/** Ritmo do ciclo de animação. */
export const LOADER_SPEEDS = ['slow', 'normal', 'fast'] as const
export type LoaderSpeed = (typeof LOADER_SPEEDS)[number]

export const LOADER_SPEED_LABELS: Record<LoaderSpeed, string> = {
  slow: 'Lenta',
  normal: 'Normal',
  fast: 'Rápida',
}

export const LOADER_SPEED_HINTS: Record<LoaderSpeed, string> = {
  slow: '1,5s por ciclo — combina com romântico e luxo.',
  normal: '1s por ciclo — o ritmo padrão.',
  fast: '0,6s por ciclo — para operação e atacado.',
}

/** Duração de um ciclo, em CSS. */
export const LOADER_SPEED_DURATION: Record<LoaderSpeed, string> = {
  slow: '1.5s',
  normal: '1s',
  fast: '0.6s',
}

/** Base do skeleton: de qual cor da loja ele é derivado. */
export const SKELETON_TINTS = ['background', 'primary', 'custom'] as const
export type SkeletonTint = (typeof SKELETON_TINTS)[number]

export const SKELETON_TINT_LABELS: Record<SkeletonTint, string> = {
  background: 'Fundo da loja, um tom abaixo',
  primary: 'Cor principal bem diluída',
  custom: 'Cor personalizada',
}

/** Loader dentro dos botões durante o envio. */
export const BUTTON_LOADER_STYLES = ['spinner', 'dots', 'text', 'none'] as const
export type ButtonLoaderStyle = (typeof BUTTON_LOADER_STYLES)[number]

export const BUTTON_LOADER_STYLE_LABELS: Record<ButtonLoaderStyle, string> = {
  spinner: 'Círculo girando',
  dots: 'Três pontos',
  text: 'Só o texto de espera',
  none: 'Nada (botão apenas desabilita)',
}

/** Liga/desliga como string — ver a nota de tipo no topo do arquivo. */
export const LOADER_TOGGLES = ['on', 'off'] as const
export type LoaderToggle = (typeof LOADER_TOGGLES)[number]

/** Limite do texto do loader. Frase curta: ela é lida durante uma espera. */
export const LOADER_TEXT_MAX_LENGTH = 60

/**
 * Defaults. Regra do projeto: campo novo cai no comportamento histórico —
 * ninguém pode ver a loja mudar por causa de um deploy.
 *
 * As duas exceções conscientes são `pageLoader` e `skeleton`, ambos `'on'`.
 * Eles não alteram nenhuma página já renderizada: aparecem SÓ durante uma
 * espera que já existia (hoje, em branco). E o loader de página só se revela
 * depois de 150ms (ver `--loader-delay` em `globals.css`), então a navegação
 * rápida continua sem nenhum piscar.
 */
export const LOADING_DEFAULTS = {
  loaderStyle: 'petala',
  loaderColor: 'primary',
  loaderSpeed: 'normal',
  loaderTextEnabled: 'on',
  skeletonEnabled: 'on',
  skeletonTint: 'background',
  buttonLoaderStyle: 'spinner',
  pageLoaderEnabled: 'on',
} as const satisfies Pick<
  StoreTheme,
  | 'loaderStyle'
  | 'loaderColor'
  | 'loaderSpeed'
  | 'loaderTextEnabled'
  | 'skeletonEnabled'
  | 'skeletonTint'
  | 'buttonLoaderStyle'
  | 'pageLoaderEnabled'
>

/** Texto padrão quando a loja não escreveu o seu. */
export const DEFAULT_LOADER_TEXT = 'Preparando tudo…'

/**
 * Rótulo anunciado a leitores de tela. Fixo e descritivo, independente do
 * texto decorativo: "Preparando seu arranjo…" é bonito na tela e vago no
 * leitor de tela, que precisa saber que a PÁGINA está carregando.
 */
export const LOADER_ARIA_LABEL = 'Carregando'

/**
 * Lê uma configuração de carregamento, caindo no default.
 *
 * Devolve `StoreTheme[K]` — a união inteira — e não o tipo do valor default.
 * Se devolvesse o default, `loadingValue(theme, 'skeletonEnabled') === 'off'`
 * viraria erro de compilação ("sem sobreposição"), porque o TypeScript acharia
 * que o retorno só pode ser `'on'`.
 */
export function loadingValue<K extends keyof typeof LOADING_DEFAULTS>(
  theme: Partial<StoreTheme> | undefined,
  key: K,
): StoreTheme[K] {
  const value = theme?.[key]
  return (value || LOADING_DEFAULTS[key]) as StoreTheme[K]
}

/** Texto visível do loader ('' quando a loja desligou o texto). */
export function loaderText(theme: Partial<StoreTheme> | undefined): string {
  if (loadingValue(theme, 'loaderTextEnabled') === 'off') return ''
  return theme?.loaderText?.trim() || DEFAULT_LOADER_TEXT
}
