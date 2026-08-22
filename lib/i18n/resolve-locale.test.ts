import { describe, expect, it } from 'vitest'
import type { NextRequest } from 'next/server'
import { LOCALE_COOKIE, resolveLocaleFromRequest } from './resolve-locale'

function request(opts: {
  cookie?: string
  acceptLanguage?: string
}): NextRequest {
  return {
    cookies: {
      get: (name: string) =>
        name === LOCALE_COOKIE && opts.cookie
          ? { name, value: opts.cookie }
          : undefined,
    },
    headers: {
      get: (name: string) =>
        name === 'accept-language' ? (opts.acceptLanguage ?? null) : null,
    },
  } as unknown as NextRequest
}

describe('resolveLocaleFromRequest', () => {
  /* T1 — a precedência entre os níveis que rodam no edge. */
  it('o cookie vence o Accept-Language', () => {
    expect(
      resolveLocaleFromRequest(
        request({ cookie: 'es-419', acceptLanguage: 'en-US' }),
      ),
    ).toBe('es-419')
  })

  it('usa o Accept-Language quando não há cookie', () => {
    expect(
      resolveLocaleFromRequest(request({ acceptLanguage: 'en-GB,en;q=0.9' })),
    ).toBe('en-US')
  })

  it('cai no padrão quando não há sinal nenhum', () => {
    expect(resolveLocaleFromRequest(request({}))).toBe('pt-BR')
  })

  /*
   * T3 no nível do edge: o cookie é controlado pelo usuário. Um valor
   * adulterado precisa ser IGNORADO e a cadeia seguir — nunca lançar, e nunca
   * ser usado para montar caminho de arquivo.
   */
  it('ignora cookie adulterado e segue a cadeia', () => {
    expect(
      resolveLocaleFromRequest(
        request({ cookie: '../../etc/passwd', acceptLanguage: 'en-US' }),
      ),
    ).toBe('en-US')

    expect(resolveLocaleFromRequest(request({ cookie: 'zz-ZZ' }))).toBe('pt-BR')
    expect(
      resolveLocaleFromRequest(request({ cookie: 'x'.repeat(5000) })),
    ).toBe('pt-BR')
  })
})
