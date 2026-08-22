import { describe, expect, it } from 'vitest'
import type { FormatContext } from '@/lib/i18n/format-context'
import {
  formatCurrency,
  formatDateShort,
  formatDateTime,
  formatPercent,
} from './format'

const BR: FormatContext = {
  locale: 'pt-BR',
  currency: 'BRL',
  timeZone: 'America/Sao_Paulo',
}

describe('formatCurrency', () => {
  /*
   * T5 — o teste que trava a separação dos eixos.
   *
   * A moeda é da LOJA; o agrupamento é do LEITOR. Se um dia alguém derivar a
   * moeda do locale, este teste quebra — que é exatamente o ponto: seria um
   * bug de preço, a classe de erro mais cara possível numa vitrine.
   */
  it('mantém a moeda da loja quando o leitor está em inglês', () => {
    const asBrazilian = formatCurrency(123456, BR)
    const asAmerican = formatCurrency(123456, { ...BR, locale: 'en-US' })

    // Mesma moeda nos dois.
    expect(asBrazilian).toContain('R$')
    expect(asAmerican).toContain('R$')

    // Agrupamento diferente: 1.234,56 vs 1,234.56
    expect(asBrazilian).toContain('1.234,56')
    expect(asAmerican).toContain('1,234.56')
  })

  it('respeita uma loja em outra moeda', () => {
    const lisboa = formatCurrency(123456, {
      locale: 'pt-BR',
      currency: 'EUR',
      timeZone: 'Europe/Lisbon',
    })
    expect(lisboa).toContain('€')
    expect(lisboa).not.toContain('R$')
  })

  it('sem contexto usa os valores históricos — nada muda', () => {
    expect(formatCurrency(123456)).toBe(formatCurrency(123456, BR))
  })
})

describe('datas', () => {
  it('usa o fuso da LOJA, não o do processo', () => {
    // 02:00 UTC de 02/03 ainda é 01/03 em São Paulo.
    const iso = '2026-03-02T02:00:00.000Z'
    expect(formatDateShort(iso, BR)).toBe('01/03/2026')
    expect(formatDateShort(iso, { ...BR, timeZone: 'UTC' })).toBe('02/03/2026')
  })

  /*
   * Asserção por PARTES, não por igualdade: o separador do CLDR muda entre
   * versões do Node (o espaço antes de "R$" já migrou de U+00A0 para U+202F).
   * Travar a string inteira transforma um bump de runtime em teste vermelho.
   */
  it('muda o formato com o locale mas não o instante', () => {
    const iso = '2026-06-20T17:30:00.000Z'
    const br = formatDateTime(iso, BR)
    expect(br).toContain('20/06/2026')
    expect(br).toContain('14:30')

    // en-US inverte mês/dia — mesmo instante, outra apresentação.
    const us = formatDateTime(iso, { ...BR, locale: 'en-US' })
    expect(us).toContain('06/20/2026')
  })
})

describe('formatPercent', () => {
  it('formata a razão como percentual do locale', () => {
    expect(formatPercent(0.15, BR)).toBe('15%')
    expect(formatPercent(0.1567, BR, 1)).toBe('15,7%')
  })
})
