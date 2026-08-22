import { describe, expect, it } from 'vitest'
import { negotiateAcceptLanguage, negotiateLocale } from './negotiate'

describe('negotiateLocale', () => {
  it('aceita correspondência exata', () => {
    expect(negotiateLocale('en-US')).toBe('en-US')
    expect(negotiateLocale('es-419')).toBe('es-419')
  })

  it('resolve os aliases declarados', () => {
    expect(negotiateLocale('pt-PT')).toBe('pt-BR')
    expect(negotiateLocale('en-GB')).toBe('en-US')
    expect(negotiateLocale('es-MX')).toBe('es-419')
    expect(negotiateLocale('es-AR')).toBe('es-419')
    // Peninsular cai no latino — desalinhamento assumido (ADR-0015).
    expect(negotiateLocale('es-ES')).toBe('es-419')
  })

  it('cai na mesma língua quando a região é desconhecida', () => {
    expect(negotiateLocale('es-BO')).toBe('es-419')
    expect(negotiateLocale('pt-MZ')).toBe('pt-BR')
  })

  /*
   * T3 — locale inválido NUNCA lança. O valor vem de cookie e de query, ou
   * seja, do usuário: um cookie adulterado não pode virar 500 na vitrine.
   */
  it('devolve null para entrada inválida, sem lançar', () => {
    expect(negotiateLocale('zz-ZZ')).toBeNull()
    expect(negotiateLocale('')).toBeNull()
    expect(negotiateLocale('   ')).toBeNull()
    expect(negotiateLocale(undefined)).toBeNull()
    expect(negotiateLocale('../../etc/passwd')).toBeNull()
    expect(negotiateLocale('<script>alert(1)</script>')).toBeNull()
  })

  /*
   * T2 — o Accept-Language é negociado contra o que a LOJA oferece, não
   * contra a lista global. Loja monolíngue não serve inglês ao turista.
   */
  it('respeita o conjunto que a loja oferece', () => {
    expect(negotiateLocale('en-US', ['pt-BR'])).toBeNull()
    expect(negotiateLocale('en-GB', ['pt-BR', 'en-US'])).toBe('en-US')
  })
})

describe('negotiateAcceptLanguage', () => {
  it('respeita a ordem de qualidade', () => {
    expect(negotiateAcceptLanguage('es-MX;q=0.9,en-US;q=1.0')).toBe('en-US')
    expect(negotiateAcceptLanguage('en-US;q=0.2,es-MX;q=0.8')).toBe('es-419')
  })

  it('ignora entradas com q=0', () => {
    expect(negotiateAcceptLanguage('en-US;q=0,pt-BR;q=0.5')).toBe('pt-BR')
  })

  it('trata curinga e header ausente', () => {
    expect(negotiateAcceptLanguage('*')).toBe('pt-BR')
    expect(negotiateAcceptLanguage(null)).toBeNull()
    expect(negotiateAcceptLanguage('zz,yy')).toBeNull()
  })

  it('limita o trabalho para um header hostil', () => {
    const hostile = Array.from({ length: 500 }, (_, i) => `xx-${i}`).join(',')
    expect(negotiateAcceptLanguage(`${hostile},pt-BR`)).toBeNull()
  })

  it('filtra pelos locales da loja', () => {
    expect(negotiateAcceptLanguage('en-US,pt-BR', ['pt-BR'])).toBe('pt-BR')
  })
})
