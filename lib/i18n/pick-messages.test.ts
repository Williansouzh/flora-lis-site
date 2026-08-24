import { describe, expect, it } from 'vitest'
import { pickMessages } from './pick-messages'

const CATALOG = {
  admin: {
    nav: { label: 'Navegação', links: { pedidos: 'Pedidos' } },
    orders: { title: 'Pedidos', huge: 'x'.repeat(100) },
  },
  common: { actions: { save: 'Salvar' } },
  errors: { NOT_FOUND: 'Não encontrado' },
}

describe('pickMessages', () => {
  it('leva apenas os namespaces pedidos', () => {
    const picked = pickMessages(CATALOG, ['admin.nav', 'common'])

    expect(picked).toEqual({
      admin: { nav: CATALOG.admin.nav },
      common: CATALOG.common,
    })
  })

  /*
   * O ponto do helper: o que NÃO foi pedido não pode viajar até o cliente.
   * Se `admin.orders` vazar aqui, ele vaza no bundle de toda rota do painel.
   */
  it('não arrasta namespaces irmãos', () => {
    const picked = pickMessages(CATALOG, ['admin.nav'])

    expect(picked.admin).not.toHaveProperty('orders')
    expect(picked).not.toHaveProperty('errors')
  })

  it('preserva a estrutura aninhada esperada pelo provider', () => {
    const picked = pickMessages(CATALOG, ['admin.nav.links'])

    expect(picked).toEqual({
      admin: { nav: { links: { pedidos: 'Pedidos' } } },
    })
  })

  it('combina namespaces que compartilham o mesmo pai', () => {
    const picked = pickMessages(CATALOG, ['admin.nav', 'admin.orders'])

    expect(Object.keys(picked.admin as object).sort()).toEqual([
      'nav',
      'orders',
    ])
  })

  /* Namespace inexistente não pode quebrar o render — só não contribui nada. */
  it('ignora namespace ausente sem lançar', () => {
    expect(pickMessages(CATALOG, ['admin.naoExiste'])).toEqual({ admin: {} })
    expect(pickMessages(CATALOG, ['nada.de.nada'])).toEqual({})
    expect(pickMessages({}, ['admin.nav'])).toEqual({})
  })
})
