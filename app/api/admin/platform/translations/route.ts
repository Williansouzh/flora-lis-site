import { NextResponse } from 'next/server'
import { apiFetch, ApiError } from '@/lib/api/client'
import { withSuperAdminSession } from '@/lib/api/route-helpers'
import { apiBaselineMessages } from '@/lib/i18n/api-baseline'
import { baselineMessages, hashBaseline } from '@/lib/i18n/baseline'
import { assertTranslatable } from '@/lib/i18n/validate-override'
import { isSupportedLocale } from '@/types/i18n'

interface StoredOverride {
  key: string
  value: string
  baselineHash: string
  updatedAt: string
}

/**
 * Catálogo de um idioma como o painel precisa ver: baseline, tradução atual e
 * se ela envelheceu.
 *
 * A junção acontece AQUI porque o baseline vive no frontend — a API guarda os
 * overrides mas não conhece o texto original (ver o cabeçalho de
 * `api/src/modules/i18n/translations.service.ts`).
 *
 * São DOIS baselines, de origens diferentes: o da interface vem de `messages/`,
 * em arquivo; o dos e-mails vem da própria API, por HTTP, porque aqueles
 * arquivos vivem na imagem dela. Para quem traduz, a diferença é só o prefixo
 * `api.` na chave — a tela é uma só.
 */
export const GET = withSuperAdminSession(async ({ request }) => {
  const url = new URL(request.url)
  const locale = url.searchParams.get('locale') ?? ''
  const namespace = url.searchParams.get('namespace') ?? ''

  if (!isSupportedLocale(locale)) {
    throw new ApiError(400, 'I18N_UNSUPPORTED_LOCALE', 'Idioma inválido.', {
      locale,
    })
  }

  const { overrides } = await apiFetch<{ overrides: StoredOverride[] }>(
    `/i18n/overrides/managed?locale=${encodeURIComponent(locale)}`,
    { auth: 'admin' },
  )
  const byKey = new Map(overrides.map((row) => [row.key, row]))

  const entries = Object.entries({
    ...baselineMessages(),
    ...(await apiBaselineMessages()),
  })
    .filter(([key]) => !namespace || key.startsWith(`${namespace}.`))
    .map(([key, baseline]) => {
      const stored = byKey.get(key)
      return {
        key,
        baseline,
        value: stored?.value ?? null,
        // O pt-BR mudou depois de a tradução ter sido escrita.
        stale: Boolean(
          stored && stored.baselineHash !== hashBaseline(baseline),
        ),
      }
    })
    .sort((a, b) => a.key.localeCompare(b.key))

  const translated = entries.filter((entry) => entry.value !== null).length
  return {
    entries,
    coverage: { translated, total: entries.length },
  }
})

/** Publica uma tradução. Valida contra o baseline ANTES de chamar a API. */
export const PUT = withSuperAdminSession(async ({ request }) => {
  const body = (await request.json()) as {
    locale?: string
    key?: string
    value?: string
  }

  if (!isSupportedLocale(body.locale)) {
    throw new ApiError(400, 'I18N_UNSUPPORTED_LOCALE', 'Idioma inválido.', {
      locale: body.locale ?? '',
    })
  }
  if (!body.key || typeof body.value !== 'string') {
    throw new ApiError(400, 'VALIDATION_FAILED', 'Chave e texto obrigatórios.')
  }

  const baseline = await assertTranslatable(body.key, body.value)

  await apiFetch('/i18n/overrides', {
    method: 'PUT',
    auth: 'admin',
    body: {
      locale: body.locale,
      key: body.key,
      value: body.value,
      baselineHash: hashBaseline(baseline),
    },
  })

  return new NextResponse(null, { status: 204 })
})
