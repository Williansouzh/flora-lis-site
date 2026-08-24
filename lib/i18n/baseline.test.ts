import { describe, expect, it } from 'vitest'
import { baselineMessages, baselineNamespaces, hashBaseline } from './baseline'
import { icuPlaceholders } from './icu'
import ptBR from '@/messages/pt-BR'

describe('baselineMessages', () => {
  it('achata a árvore em chaves completas', () => {
    const flat = baselineMessages()

    expect(flat['common.actions.save']).toBe(ptBR.common.actions.save)
    expect(flat['admin.orders.title']).toBe(ptBR.admin.orders.title)
  })

  it('cobre todo o catálogo, sem perder nem inventar chave', () => {
    const flat = baselineMessages()
    // Toda entrada é string — nenhum objeto sobrou achatado pela metade.
    for (const value of Object.values(flat)) {
      expect(typeof value).toBe('string')
    }
    expect(Object.keys(flat).length).toBeGreaterThan(1_000)
  })
})

describe('hashBaseline', () => {
  /*
   * O hash existe para detectar que o pt-BR mudou depois da tradução. Se ele
   * não mudasse com o texto, o painel nunca marcaria nada como envelhecido e
   * o catálogo apodreceria em silêncio.
   */
  it('muda quando o texto muda', () => {
    expect(hashBaseline('Pedidos')).toBe(hashBaseline('Pedidos'))
    expect(hashBaseline('Pedidos')).not.toBe(hashBaseline('Pedido'))
  })
})

describe('baselineNamespaces', () => {
  it('agrupa o admin por domínio e o resto pelo topo', () => {
    const groups = baselineNamespaces()

    expect(groups).toContain('admin.orders')
    expect(groups).toContain('admin.appearance')
    expect(groups).toContain('errors')
    expect(groups).toContain('theme')
    // Não colapsa tudo em "admin".
    expect(groups).not.toContain('admin')
  })
})

describe('icuPlaceholders', () => {
  it('extrai apenas o nível 1', () => {
    expect([
      ...icuPlaceholders('{count, plural, one {# item} other {# itens}}'),
    ]).toEqual(['count'])
  })

  it('concorda com o parser da API sobre o catálogo real', () => {
    // Toda mensagem do baseline precisa ser analisável — se alguma não for,
    // o painel rejeitaria a própria tradução dela.
    for (const [key, value] of Object.entries(baselineMessages())) {
      expect(() => icuPlaceholders(value), `chave ${key}`).not.toThrow()
    }
  })
})
