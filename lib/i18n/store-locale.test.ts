import { describe, expect, it } from 'vitest'
import { clampToStoreLocales, isStorefrontRequest } from './store-locale'
import { PLATFORM_DOMAIN } from '@/lib/platform-host'

describe('clampToStoreLocales', () => {
  const ptOnly = { default: 'pt-BR' as const, supported: ['pt-BR' as const] }

  it('loja só em português ignora navegador em inglês', () => {
    expect(clampToStoreLocales('en-US', ptOnly)).toBe('pt-BR')
    expect(clampToStoreLocales('es-419', ptOnly)).toBe('pt-BR')
  })

  it('mantém um idioma que a loja oferece', () => {
    const multi = { default: 'pt-BR' as const, supported: ['pt-BR' as const, 'en-US' as const] }
    expect(clampToStoreLocales('en-US', multi)).toBe('en-US')
    expect(clampToStoreLocales('es-419', multi)).toBe('pt-BR')
  })
})

describe('isStorefrontRequest', () => {
  it('vitrine de loja', () => {
    expect(isStorefrontRequest('/', `digna.${PLATFORM_DOMAIN}`)).toBe(true)
    expect(isStorefrontRequest('/produtos/x', `digna.${PLATFORM_DOMAIN}`)).toBe(true)
  })

  it('painel, API e plataforma ficam de fora', () => {
    expect(isStorefrontRequest('/admin/pedidos', `digna.${PLATFORM_DOMAIN}`)).toBe(false)
    expect(isStorefrontRequest('/api/orders', `digna.${PLATFORM_DOMAIN}`)).toBe(false)
    expect(isStorefrontRequest('/plataforma/precos', `digna.${PLATFORM_DOMAIN}`)).toBe(false)
    expect(isStorefrontRequest('/', PLATFORM_DOMAIN)).toBe(false)
  })
})
