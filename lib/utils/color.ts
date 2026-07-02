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
