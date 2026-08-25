import { NextResponse } from 'next/server'
import { revalidateTag } from 'next/cache'
import { apiFetch, ApiError } from '@/lib/api/client'
import { withAdminSession } from '@/lib/api/route-helpers'
import { getTenantHost, storeTag } from '@/lib/api/public-cache'
import { isSupportedLocale, type Locale } from '@/types/i18n'

/**
 * Escolhe em que idiomas a VITRINE responde.
 *
 * Não confundir com `/api/admin/me/locale`, que é o idioma do PAINEL para um
 * operador. Este é da loja: decide quais prefixos de URL existem
 * (`/en/produtos`), se o seletor aparece no header e quais `hreflang` a página
 * declara.
 *
 * O idioma padrão é acrescentado pela API mesmo que não venha na lista — é ele
 * que a URL sem prefixo responde, então ele existe de qualquer forma.
 */
export const PATCH = withAdminSession(async ({ request }) => {
  const body = (await request.json()) as { locales?: unknown }
  const raw = Array.isArray(body.locales) ? body.locales : null

  if (!raw) {
    throw new ApiError(400, 'VALIDATION_FAILED', 'Envie a lista de idiomas.')
  }

  const invalid = raw.find((locale) => !isSupportedLocale(locale))
  if (invalid !== undefined) {
    throw new ApiError(400, 'I18N_UNSUPPORTED_LOCALE', 'Idioma inválido.', {
      locale: String(invalid),
    })
  }

  await apiFetch('/tenants/me', {
    method: 'PATCH',
    auth: 'admin',
    body: { supportedLocales: raw as Locale[] },
  })

  /*
   * A vitrine lê os idiomas da loja pelo payload CACHEADO de `/tenants/current`
   * (ver `tenantRepository.currentCached`). Sem invalidar, o lojista salvaria e
   * o seletor só apareceria quando o cache expirasse — parecendo que salvar não
   * funcionou.
   */
  revalidateTag(storeTag(await getTenantHost()), 'max')

  return new NextResponse(null, { status: 204 })
})
