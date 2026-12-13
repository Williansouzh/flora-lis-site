/**
 * Paleta do hero "em flor", derivada de UMA cor.
 *
 * O dono escolhe uma cor (a cor da campanha, ou a cor principal da loja) e o
 * sistema monta o resto: três tons de fundo para o gradiente, a cor da luz
 * atrás do buquê, a vinheta, a cor do texto e as cores das pétalas. Assim um
 * Dia das Mães rosa-antigo e um Natal verde saem do mesmo componente, sem
 * ninguém desenhar gradiente à mão.
 *
 * Duas famílias, escolhidas pela luminosidade da cor:
 *  - **profunda** (cor escura/saturada): fundo escuro, texto claro, luz quente;
 *  - **suave** (cor clara): fundo claro, texto escuro, luz branca.
 *
 * O texto NUNCA é decidido só pela família: é sempre conferido contra o fundo
 * (razão de contraste WCAG) e trocado se ficar abaixo do mínimo — porque uma
 * cor do meio, nem clara nem escura, é justamente a que erra.
 */

export interface FlowerTheme {
  mode: 'deep' | 'soft'
  /** Tons do gradiente de fundo, do mais claro ao mais escuro. */
  bg: string
  bg2: string
  bg3: string
  /** Cor da luz/halo atrás do buquê. */
  glow: string
  /** Cor da vinheta (já com transparência). */
  shade: string
  /** Texto principal e acento (botão, filete). */
  ink: string
  accent: string
  /** Cores das pétalas. */
  petals: string[]
}

/** Contraste mínimo do texto do banner (WCAG AA para texto normal). */
export const MIN_TEXT_CONTRAST = 4.5

const FALLBACK_ACCENT = '#a3235f'

interface Hsl {
  h: number
  s: number
  l: number
}

export function parseHex(input: string | undefined | null): [number, number, number] | null {
  const raw = (input ?? '').trim().replace(/^#/, '')
  const full =
    raw.length === 3
      ? raw
          .split('')
          .map((c) => c + c)
          .join('')
      : raw
  if (!/^[0-9a-f]{6}$/i.test(full)) return null
  return [
    parseInt(full.slice(0, 2), 16),
    parseInt(full.slice(2, 4), 16),
    parseInt(full.slice(4, 6), 16),
  ]
}

function rgbToHsl([r, g, b]: [number, number, number]): Hsl {
  const rn = r / 255
  const gn = g / 255
  const bn = b / 255
  const max = Math.max(rn, gn, bn)
  const min = Math.min(rn, gn, bn)
  const l = (max + min) / 2
  const d = max - min
  if (d === 0) return { h: 0, s: 0, l }
  const s = d / (1 - Math.abs(2 * l - 1))
  let h: number
  if (max === rn) h = ((gn - bn) / d) % 6
  else if (max === gn) h = (bn - rn) / d + 2
  else h = (rn - gn) / d + 4
  return { h: (h * 60 + 360) % 360, s, l }
}

function hslToHex({ h, s, l }: Hsl): string {
  const c = (1 - Math.abs(2 * l - 1)) * s
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1))
  const m = l - c / 2
  const [r, g, b] =
    h < 60
      ? [c, x, 0]
      : h < 120
        ? [x, c, 0]
        : h < 180
          ? [0, c, x]
          : h < 240
            ? [0, x, c]
            : h < 300
              ? [x, 0, c]
              : [c, 0, x]
  const to = (v: number) =>
    Math.round(Math.min(1, Math.max(0, v + m)) * 255)
      .toString(16)
      .padStart(2, '0')
  return `#${to(r)}${to(g)}${to(b)}`
}

const clamp = (v: number, min: number, max: number) =>
  Math.min(max, Math.max(min, v))

/** Luminância relativa (WCAG). */
function luminance([r, g, b]: [number, number, number]): number {
  const f = (v: number) => {
    const c = v / 255
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  }
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b)
}

/** Razão de contraste WCAG entre duas cores hex (1 a 21). */
export function contrastRatio(a: string, b: string): number {
  const ra = parseHex(a)
  const rb = parseHex(b)
  if (!ra || !rb) return 1
  const [hi, lo] = [luminance(ra), luminance(rb)].sort((x, y) => y - x)
  return (hi + 0.05) / (lo + 0.05)
}

/**
 * Luminância relativa de um HSL. Existe para a busca abaixo: o `L` do HSL NÃO é
 * claridade percebida — um azul-turquesa com L 0.36 é bem mais luminoso que um
 * vermelho com o mesmo L, e é por isso que controlar o gradiente pelo L fazia
 * o texto ficar ilegível em parte dos matizes.
 */
function luminanceOf(hsl: Hsl): number {
  const rgb = parseHex(hslToHex(hsl))
  return rgb ? luminance(rgb) : 0
}

/** Acha o `L` que dá a luminância pedida para um matiz e uma saturação. */
function lightnessFor(h: number, s: number, targetY: number): number {
  let lo = 0
  let hi = 1
  for (let i = 0; i < 18; i++) {
    const mid = (lo + hi) / 2
    if (luminanceOf({ h, s, l: mid }) < targetY) lo = mid
    else hi = mid
  }
  return (lo + hi) / 2
}

/** Cor mais clara que a base quando a cor é "profunda" ou "suave"? Limiar de luminância. */
const DEEP_BELOW_LUMINANCE = 0.25

export function deriveFlowerTheme(accentHex: string | undefined | null): FlowerTheme {
  const rgb = parseHex(accentHex) ?? parseHex(FALLBACK_ACCENT)!
  const base = rgbToHsl(rgb)
  // Cinza puro (sem matiz) ganha um pouco de cor para o gradiente não morrer.
  const sat = base.s < 0.08 ? 0.08 : base.s
  const { h } = base

  /** Tom com a luminância pedida (e não o L do HSL) — ver `luminanceOf`. */
  const tone = (s: number, y: number, dh = 0): string => {
    const hue = (h + dh + 360) % 360
    const sc = clamp(s, 0, 1)
    return hslToHex({ h: hue, s: sc, l: lightnessFor(hue, sc, y) })
  }

  if (luminance(rgb) < DEEP_BELOW_LUMINANCE) {
    // Texto claro (#fff6f4, luminância ~0.93): mesmo o tom mais claro do fundo
    // precisa ser escuro o bastante para passar no contraste.
    const ink = '#fff6f4'
    return {
      mode: 'deep',
      bg: tone(clamp(sat, 0.35, 0.8), 0.045),
      bg2: tone(clamp(sat, 0.35, 0.85), 0.1, -6),
      bg3: tone(clamp(sat, 0.3, 0.7), 0.012, 4),
      glow: tone(clamp(sat + 0.1, 0.5, 1), 0.34),
      shade: `${tone(0.5, 0.004)}8c`,
      ink,
      accent: tone(clamp(sat, 0.5, 1), 0.5),
      petals: [
        tone(clamp(sat, 0.55, 1), 0.2),
        tone(clamp(sat, 0.55, 1), 0.32, -8),
        tone(clamp(sat, 0.4, 0.9), 0.55),
        tone(clamp(sat, 0.55, 1), 0.12, 6),
      ],
    }
  }

  // Texto escuro sobre fundo claro: o tom MAIS ESCURO do gradiente (`bg3`) é o
  // pior caso e ainda precisa passar.
  return {
    mode: 'soft',
    bg: tone(clamp(sat, 0.35, 0.75), 0.78),
    bg2: tone(clamp(sat, 0.3, 0.8), 0.92, 6),
    bg3: tone(clamp(sat, 0.3, 0.7), 0.62, -4),
    glow: '#ffffff',
    shade: `${tone(clamp(sat, 0.4, 0.8), 0.1)}38`,
    ink: tone(clamp(sat, 0.3, 0.6), 0.012),
    accent: tone(clamp(sat, 0.5, 0.9), 0.2),
    petals: [
      tone(clamp(sat, 0.5, 0.95), 0.62),
      tone(clamp(sat, 0.5, 0.95), 0.5, -6),
      tone(clamp(sat, 0.4, 0.9), 0.8),
      tone(clamp(sat, 0.45, 0.9), 0.3, 8),
    ],
  }
}

/**
 * Os estilos de hero da família "em flor". São os MESMOS valores do `heroStyle`
 * da loja e do `layout` da campanha (a API aceita os dois com a mesma lista).
 */
export const FLOWER_STYLES = [
  'em_flor',
  'flor_centro',
  'flor_cheia',
  'flor_editorial',
  'flor_slides',
] as const
export type FlowerStyle = (typeof FLOWER_STYLES)[number]

export function isFlowerStyle(value: string | undefined | null): value is FlowerStyle {
  return value != null && (FLOWER_STYLES as readonly string[]).includes(value)
}

/** Estilos em tela cheia: o gradiente sobe e passa sob a barra fixa do topo. */
const FLOWER_UNDER_HEADER: ReadonlySet<string> = new Set([
  'flor_cheia',
  'flor_editorial',
  'flor_slides',
])

export function flowerPassesUnderHeader(style: string | undefined | null): boolean {
  return style != null && FLOWER_UNDER_HEADER.has(style)
}

/**
 * A barra transparente precisa saber se o que está atrás dela é ESCURO (texto
 * claro) ou CLARO (texto escuro). Nos estilos "em flor" isso depende da cor da
 * paleta, não do estilo: um Dia das Mães rosa-claro e um Natal vinho usam o
 * mesmo layout e pedem barras opostas.
 */
export function flowerHeaderOverDark(style: string | undefined | null, accent?: string): boolean {
  if (!flowerPassesUnderHeader(style)) return false
  return deriveFlowerTheme(accent).mode === 'deep'
}

/**
 * Cor-base ESCURA com a tonalidade de `hex`, para o fundo de um slide de buquê.
 * Buquê rosa-claro sobre fundo rosa-claro some; sobre o mesmo rosa, escuro e
 * fechado, ele estoura. Mantém o matiz, segura a saturação num meio-termo vivo
 * e fixa a luminosidade baixa — assim o tema derivado cai sempre na família
 * `deep` (texto claro, contraste já garantido pelo `deriveFlowerTheme`).
 */
export function deepAccentFrom(hex: string | undefined | null, fallback?: string): string {
  const rgb = parseHex(hex)
  if (!rgb) return fallback ?? deriveFlowerTheme(fallback).accent
  const { h, s } = rgbToHsl(rgb)
  return hslToHex({ h, s: clamp(s, 0.45, 0.8), l: 0.3 })
}
