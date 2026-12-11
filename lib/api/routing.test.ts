import { describe, expect, it } from 'vitest'
import { moduleOf, normalizeHost, resolveApiBase, routingFromEnv } from './routing'

const NEST = 'http://nest:4000/api/v1'
const DOTNET = 'http://dotnet:4000/api/v1'

function routing(env: Record<string, string | undefined> = {}) {
  return routingFromEnv({ API_URL: NEST, DOTNET_API_URL: DOTNET, ...env })
}

describe('Strangler Fig: roteamento por loja', () => {
  it('sem DOTNET_API_URL tudo continua no Nest (padrão sem risco)', () => {
    const r = routingFromEnv({ API_URL: NEST, DOTNET_TENANT_HOSTS: 'flora-lis.floruna.com.br' })
    expect(resolveApiBase('/products', 'flora-lis.floruna.com.br', r)).toBe(NEST)
  })

  it('sem configuração nenhuma loja vai para o .NET (só as listadas explicitamente)', () => {
    const hosts = ['verdeflora-buques.floruna.com.br', 'flora-lis.floruna.com.br', 'localhost']
    const configs = [
      {},
      { DOTNET_TENANT_HOSTS: '' },
      { DOTNET_TENANT_HOSTS: ' , ,' },
      { DOTNET_TENANT_HOSTS: '*' },
    ]
    for (const env of configs) {
      for (const host of hosts) {
        expect(resolveApiBase('/products', host, routing(env))).toBe(NEST)
      }
    }
    expect(routingFromEnv({ API_URL: NEST }).dotnetHosts.size).toBe(0)
  })

  it('loja migrada vai inteira para o .NET', () => {
    const r = routing({ DOTNET_TENANT_HOSTS: 'flora-lis.floruna.com.br' })
    for (const path of ['/products', '/orders', '/auth/admin/login', '/payments/webhook', '/cash-sessions/current']) {
      expect(resolveApiBase(path, 'flora-lis.floruna.com.br', r)).toBe(DOTNET)
    }
  })

  it('loja não migrada continua no Nest', () => {
    const r = routing({ DOTNET_TENANT_HOSTS: 'flora-lis.floruna.com.br' })
    expect(resolveApiBase('/products', 'outra-loja.floruna.com.br', r)).toBe(NEST)
  })

  it('host normalizado: porta e maiúsculas não importam; domínio próprio também conta', () => {
    const r = routing({ DOTNET_TENANT_HOSTS: ' Flora-Lis.floruna.com.br , www.floraelis.com.br ' })
    expect(resolveApiBase('/products', 'FLORA-LIS.floruna.com.br:443', r)).toBe(DOTNET)
    expect(resolveApiBase('/products', 'www.floraelis.com.br', r)).toBe(DOTNET)
    expect(normalizeHost('Loja.Exemplo.com:3000')).toBe('loja.exemplo.com')
  })

  it('módulo independente dos dados da loja fica no Nest mesmo para loja migrada', () => {
    const r = routing({ DOTNET_TENANT_HOSTS: 'flora-lis.floruna.com.br' })
    expect(resolveApiBase('/i18n/messages?locale=pt-BR', 'flora-lis.floruna.com.br', r)).toBe(NEST)
    const custom = routing({ DOTNET_TENANT_HOSTS: 'flora-lis.floruna.com.br', NEST_ONLY_MODULES: 'i18n,showcase' })
    expect(resolveApiBase('/showcase', 'flora-lis.floruna.com.br', custom)).toBe(NEST)
  })

  it('sem host (build/prerender) vai para o Nest', () => {
    expect(resolveApiBase('/products', undefined, routing({ DOTNET_TENANT_HOSTS: 'flora-lis.floruna.com.br' }))).toBe(NEST)
  })

  it('módulo é o primeiro segmento do caminho', () => {
    expect(moduleOf('/products/abc?x=1')).toBe('products')
    expect(moduleOf('/i18n?locale=en')).toBe('i18n')
    expect(moduleOf('orders')).toBe('orders')
  })
})
