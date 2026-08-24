import { describe, expect, it } from 'vitest'
import { plural } from './plural'

describe('plural', () => {
  const carrinho = {
    one: '# item no carrinho',
    other: '# itens no carrinho',
  }

  it('escolhe a forma pelo idioma', () => {
    expect(plural('pt-BR', 1, carrinho)).toBe('1 item no carrinho')
    expect(plural('pt-BR', 3, carrinho)).toBe('3 itens no carrinho')
  })

  /*
   * O caso que justifica a função existir. No CLDR, o português agrupa ZERO
   * com o singular (`one: i = 0..1`) e o inglês não — `0 item` contra
   * `0 itens`. Um `count === 1` escrito à mão erraria em português e ninguém
   * notaria, porque o carrinho vazio raramente é lido em voz alta.
   */
  it('o zero cai em categorias diferentes conforme o idioma', () => {
    expect(plural('pt-BR', 0, carrinho)).toBe('0 item no carrinho')
    expect(plural('en-US', 0, carrinho)).toBe('0 itens no carrinho')
  })

  it('cai em `other` quando a forma do idioma não foi traduzida', () => {
    expect(plural('es-419', 1, { other: '# artículos' })).toBe('1 artículos')
  })

  /* `#` é a convenção do ICU — quem traduz não aprende uma segunda. */
  it('substitui todas as ocorrências de #', () => {
    expect(plural('pt-BR', 2, { other: '# de # itens' })).toBe('2 de 2 itens')
  })

  it('formata o número no idioma', () => {
    expect(plural('pt-BR', 1500, { other: '# itens' })).toBe('1.500 itens')
    expect(plural('en-US', 1500, { other: '# itens' })).toBe('1,500 itens')
  })
})
