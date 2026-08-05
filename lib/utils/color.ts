/**
 * Utilitários de cor para o tema por tenant: a loja configura poucas cores
 * (primária, destaque, fundo) e as variações (hover, fundo escuro) são
 * derivadas aqui, mantendo a harmonia do design system.
 */

function clamp255(v: number): number {
  return Math.max(0, Math.min(255, Math.round(v)))
}

function parseHex(hex: string): [number, number, number] | null {
  const m = /^#([0-9a-f]{6})$/i.exec(hex.trim())
  if (!m) return null
  const n = parseInt(m[1], 16)
  return [(n >> 16) & 0xff, (n >> 8) & 0xff, n & 0xff]
}

function toHex(r: number, g: number, b: number): string {
  return `#${[r, g, b].map((c) => clamp255(c).toString(16).padStart(2, '0')).join('')}`
}

/** Escurece a cor misturando com preto. `amount` de 0 (nada) a 1 (preto). */
export function darken(hex: string, amount: number): string {
  const rgb = parseHex(hex)
  if (!rgb) return hex
  const [r, g, b] = rgb
  return toHex(r * (1 - amount), g * (1 - amount), b * (1 - amount))
}

/** Clareia a cor misturando com branco. `amount` de 0 (nada) a 1 (branco). */
export function lighten(hex: string, amount: number): string {
  const rgb = parseHex(hex)
  if (!rgb) return hex
  const [r, g, b] = rgb
  return toHex(r + (255 - r) * amount, g + (255 - g) * amount, b + (255 - b) * amount)
}

/** Valida cor hex #rrggbb (defensivo — a API já valida no DTO). */
export function isHexColor(value: string | undefined): value is string {
  return Boolean(value && /^#[0-9a-f]{6}$/i.test(value))
}

/**
 * Cor clara? Decide se um brilho branco ou preto aparece por cima dela — é o
 * que mantém o shimmer do skeleton visível também em lojas de paleta escura.
 */
export function isLight(hex: string): boolean {
  const luminance = relativeLuminance(hex)
  return luminance === null || luminance > 0.5
}

/** Luminância relativa (WCAG 2.1, §relative luminance). */
function relativeLuminance(hex: string): number | null {
  const rgb = parseHex(hex)
  if (!rgb) return null
  const [r, g, b] = rgb.map((c) => {
    const s = c / 255
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

/**
 * Razão de contraste entre duas cores (1 a 21), pela fórmula da WCAG.
 * `null` quando alguma das cores não é hex válido.
 *
 * Referência de leitura: 4.5 é o mínimo para texto normal (AA), 3 para texto
 * grande. É o número que decide se o botão da loja tem rótulo legível.
 */
export function contrastRatio(a: string, b: string): number | null {
  const la = relativeLuminance(a)
  const lb = relativeLuminance(b)
  if (la === null || lb === null) return null
  const [light, dark] = la > lb ? [la, lb] : [lb, la]
  return (light + 0.05) / (dark + 0.05)
}
