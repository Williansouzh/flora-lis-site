import { describe, expect, it } from 'vitest'
import {
  MIN_TEXT_CONTRAST,
  contrastRatio,
  deriveFlowerTheme,
  parseHex,
} from './flower-theme'

describe('parseHex', () => {
  it('lê #rrggbb, rgb sem # e a forma curta', () => {
    expect(parseHex('#c67b6a')).toEqual([198, 123, 106])
    expect(parseHex('c67b6a')).toEqual([198, 123, 106])
    expect(parseHex('#fa0')).toEqual([255, 170, 0])
  })

  it('recusa lixo', () => {
    expect(parseHex('azul')).toBeNull()
    expect(parseHex('#12345')).toBeNull()
    expect(parseHex('')).toBeNull()
    expect(parseHex(undefined)).toBeNull()
  })
})

describe('contrastRatio', () => {
  it('preto sobre branco é 21 e cor igual é 1', () => {
    expect(contrastRatio('#000000', '#ffffff')).toBeCloseTo(21, 0)
    expect(contrastRatio('#336699', '#336699')).toBeCloseTo(1, 5)
  })
})

describe('deriveFlowerTheme', () => {
  it('cor escura vira tema profundo: fundo escuro e texto claro', () => {
    const t = deriveFlowerTheme('#a3235f')
    expect(t.mode).toBe('deep')
    expect(contrastRatio(t.ink, '#000000')).toBeGreaterThan(10) // texto claro
  })

  it('cor clara vira tema suave: fundo claro e texto escuro', () => {
    const t = deriveFlowerTheme('#f4a3b5')
    expect(t.mode).toBe('soft')
    expect(contrastRatio(t.ink, '#ffffff')).toBeGreaterThan(8) // texto escuro
  })

  it('cai numa cor padrão quando a cor é vazia ou inválida', () => {
    expect(deriveFlowerTheme('').bg).toBe(deriveFlowerTheme(undefined).bg)
    expect(deriveFlowerTheme('azul').bg).toBe(deriveFlowerTheme(null).bg)
  })

  it('devolve cores hex válidas e quatro pétalas', () => {
    const t = deriveFlowerTheme('#3f4a34')
    for (const c of [t.bg, t.bg2, t.bg3, t.glow, t.ink, t.accent, ...t.petals]) {
      expect(c).toMatch(/^#[0-9a-f]{6}$/i)
    }
    expect(t.shade).toMatch(/^#[0-9a-f]{8}$/i)
    expect(t.petals).toHaveLength(4)
  })

  it('o gradiente vai do claro para o escuro', () => {
    for (const hex of ['#a3235f', '#3f4a34', '#c67b6a', '#f4a3b5']) {
      const t = deriveFlowerTheme(hex)
      const l = (c: string) => contrastRatio(c, '#000000')
      expect(l(t.bg2)).toBeGreaterThan(l(t.bg3))
    }
  })

  it('o texto passa no contraste mínimo em qualquer cor, em todo o círculo de matizes', () => {
    const failures: string[] = []
    for (let h = 0; h < 360; h += 10) {
      for (const s of [0, 0.3, 0.6, 1]) {
        for (const l of [0.08, 0.2, 0.35, 0.5, 0.6, 0.65, 0.75, 0.9]) {
          const hex = hslHex(h, s, l)
          const t = deriveFlowerTheme(hex)
          // Pior caso: o texto é lido sobre o tom do gradiente com MENOS contraste.
          const worst = Math.min(
            contrastRatio(t.ink, t.bg),
            contrastRatio(t.ink, t.bg2),
            contrastRatio(t.ink, t.bg3),
          )
          if (worst < MIN_TEXT_CONTRAST) failures.push(`${hex} → ${worst.toFixed(2)}`)
        }
      }
    }
    expect(failures).toEqual([])
  })
})

/** Auxiliar de teste: HSL → hex, independente da implementação. */
function hslHex(h: number, s: number, l: number): string {
  const a = s * Math.min(l, 1 - l)
  const f = (n: number) => {
    const k = (n + h / 30) % 12
    const v = l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1))
    return Math.round(v * 255)
      .toString(16)
      .padStart(2, '0')
  }
  return `#${f(0)}${f(8)}${f(4)}`
}

describe('deepAccentFrom', () => {
  it('mantém o matiz e sempre cai na família escura, qualquer que seja o buquê', async () => {
    const { deepAccentFrom, deriveFlowerTheme } = await import('./flower-theme')
    for (const hex of ['#ffc0cb', '#f4a3b5', '#ffffff', '#ffe066', '#9be8d8', '#7a1230', '#2255ff']) {
      expect(deriveFlowerTheme(deepAccentFrom(hex)).mode).toBe('deep')
    }
    // Rosa-claro continua rosa: o vermelho ainda domina o azul.
    const pink = deepAccentFrom('#ffc0cb')
    expect(parseInt(pink.slice(1, 3), 16)).toBeGreaterThan(parseInt(pink.slice(5, 7), 16))
  })

  it('sem cor (foto cinza) usa a cor-base da loja', async () => {
    const { deepAccentFrom } = await import('./flower-theme')
    expect(deepAccentFrom(null, '#b84a63')).toBe('#b84a63')
  })
})

describe('estilos da família em flor', () => {
  it('só os de tela cheia passam sob a barra, e a barra segue a paleta', async () => {
    const { flowerPassesUnderHeader, flowerHeaderOverDark, isFlowerStyle } = await import('./flower-theme')
    expect(isFlowerStyle('flor_slides')).toBe(true)
    expect(isFlowerStyle('imersivo')).toBe(false)
    expect(flowerPassesUnderHeader('em_flor')).toBe(false)
    expect(flowerPassesUnderHeader('flor_centro')).toBe(false)
    expect(flowerPassesUnderHeader('flor_cheia')).toBe(true)
    expect(flowerHeaderOverDark('flor_cheia', '#7a1230')).toBe(true) // fundo escuro: barra clara
    expect(flowerHeaderOverDark('flor_cheia', '#f4c7d3')).toBe(false) // fundo claro: barra escura
    expect(flowerHeaderOverDark('em_flor', '#7a1230')).toBe(false) // não passa sob a barra
    expect(flowerHeaderOverDark('imersivo', '#7a1230')).toBe(false)
  })
})
