import { describe, expect, it } from 'vitest'
import { interpolate, interpolateParts } from './interpolate'

describe('interpolate', () => {
  it('substitui pelo nome', () => {
    expect(interpolate('Taxa: {fee}', { fee: 'R$ 10' })).toBe('Taxa: R$ 10')
  })

  it('substitui todas as ocorrências', () => {
    expect(interpolate('{a} e {a}', { a: 'x' })).toBe('x e x')
  })

  /*
   * Placeholder sem valor fica visível na tela em vez de virar "undefined".
   * Feio de propósito: quem vê o buraco copia a chave e procura no painel de
   * tradução — "undefined" não diz de onde veio.
   */
  it('deixa o placeholder cru quando falta o valor', () => {
    expect(interpolate('Oi {nome}', {})).toBe('Oi {nome}')
  })

  it('aceita número', () => {
    expect(interpolate('{n} itens', { n: 3 })).toBe('3 itens')
  })
})

describe('interpolateParts', () => {
  it('separa a ênfase do resto', () => {
    expect(
      interpolateParts('Cupom <b>{code}</b> aplicado!', { code: 'ABC' }),
    ).toEqual([
      { text: 'Cupom ', bold: false },
      { text: 'ABC', bold: true },
      { text: ' aplicado!', bold: false },
    ])
  })

  it('texto sem ênfase vira uma parte só', () => {
    expect(interpolateParts('Oi {nome}', { nome: 'Ana' })).toEqual([
      { text: 'Oi Ana', bold: false },
    ])
  })

  /*
   * O valor interpolado NÃO vira marcação: um cupom chamado `<b>X</b>` é
   * texto do usuário, e a divisão acontece depois da substituição só porque a
   * ênfase vem do CATÁLOGO — que é conteúdo confiável.
   */
  it('não deixa o valor do usuário criar ênfase nova', () => {
    const parts = interpolateParts('Cupom {code} aplicado!', {
      code: '<b>HACK</b>',
    })
    expect(parts.every((part) => !part.bold)).toBe(true)
  })
})
