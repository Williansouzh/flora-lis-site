import { describe, expect, it } from 'vitest'
import { createTranslator } from 'next-intl'
import { SUPPORTED_LOCALES, type Locale } from '@/types/i18n'
import ptBR from '@/messages/pt-BR'
import enUS from '@/messages/en-US'
import es419 from '@/messages/es-419'

const CATALOGS: Record<Locale, Record<string, unknown>> = {
  'pt-BR': ptBR as unknown as Record<string, unknown>,
  'en-US': enUS as unknown as Record<string, unknown>,
  'es-419': es419 as unknown as Record<string, unknown>,
}

function flatten(value: unknown, prefix = ''): [string, string][] {
  if (typeof value === 'string') return [[prefix, value]]
  if (!value || typeof value !== 'object') return []
  return Object.entries(value).flatMap(([key, child]) =>
    flatten(child, prefix ? `${prefix}.${key}` : key),
  )
}

/*
 * Parâmetros plausíveis para TODA chave. Um valor a mais não atrapalha; o que
 * quebra é um a menos — e aí o next-intl chama `onError`, que é exatamente o
 * que queremos ver aqui, e não em produção.
 */
const VALUES: Record<string, unknown> = {
  count: 2,
  status: 503,
  min: 3,
  max: 10,
  name: 'Ana',
  names: 'a, b',
  store: 'Flora',
  year: 2026,
  date: '12/05',
  code: 'ABC',
  discount: '10%',
  minOrder: 'R$ 50',
  maxUses: 3,
  limit: 2,
  expiresAt: new Date('2026-05-12'),
  price: 'R$ 10',
  fee: 'R$ 10',
  total: 5,
  translated: 3,
  page: 1,
  pages: 2,
  index: 1,
  number: 1,
  seconds: 30,
  mb: 8,
  time: '14:30',
  points: 5,
  units: 2,
  lots: 1,
  message: 'oi',
  stock: 4,
  product: 'Buquê',
  variant: 'M',
  fields: 'nome',
  error: 'x',
  value: 'exemplo',
  options: 'romance, buques',
  customer: 'Ana',
  condition: 'min',
  hasExpiry: 'yes',
  state: 'out',
  type: 'sangria',
  reason: ' · troco',
  done: 'yes',
  itemCount: 2,
  domain: 'floruna.com.br',
  example: '/en/produtos',
  language: 'Português (Brasil)',
  days: 14,
  plan: 'Essencial',
  url: 'https://loja.floruna.com.br/meu-pedido/1',
  id: 'A1B2C3',
  doc: 'NFC-e',
  comment: 'mais rosas',
  finish: 'impresso',
  carrier: 'Correios',
  service: 'PAC',
}

/**
 * `code` é os DOIS: placeholder `{code}` no cupom e tag `<code>` no webhook.
 * Um valor só não serve para ambos — daí olhar a mensagem antes de decidir.
 */
function valuesFor(message: string): Record<string, unknown> {
  const tags = [...message.matchAll(/<([a-zA-Z][a-zA-Z0-9-]*)>/g)].map(
    (m) => m[1],
  )
  const asElement = Object.fromEntries(
    tags.map((tag) => [tag, (chunks: unknown) => chunks]),
  )
  return { ...VALUES, ...asElement }
}

/*
 * A rede que a tradução manual precisa.
 *
 * O gate de arquivo confere placeholders e tags comparando TEXTO; isto executa
 * o runtime de verdade — plural com categoria que o idioma não tem, `select`
 * sem ramo `other`, chave que o catálogo perdeu. Nada disso quebra o build, e
 * em produção vira a chave crua na tela de quem lê naquele idioma.
 */
describe('catálogos renderizam em todos os idiomas', () => {
  it.each(SUPPORTED_LOCALES)('%s formata todas as chaves', (locale) => {
    const broken: string[] = []
    const t = createTranslator({
      locale,
      messages: CATALOGS[locale],
      onError: (error) => broken.push(error.message.slice(0, 120)),
    })

    for (const [key, message] of flatten(CATALOGS[locale])) {
      // O cast existe porque a chave vem de uma varredura em runtime.
      ;(t as unknown as (k: string, v: unknown) => string)(
        key,
        valuesFor(message),
      )
    }

    expect(broken).toEqual([])
  })
})
