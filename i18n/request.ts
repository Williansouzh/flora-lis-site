import { getRequestConfig } from 'next-intl/server'
import { headers } from 'next/headers'
import { IntlErrorCode } from 'next-intl'
import {
  DEFAULT_LOCALE,
  isSupportedLocale,
  normalizeStoreLocales,
  type Locale,
} from '@/types/i18n'
import {
  LOCALE_HEADER,
  LOCALE_PINNED_HEADER,
  PATHNAME_HEADER,
} from '@/lib/i18n/resolve-locale'
import { clampToStoreLocales, isStorefrontRequest } from '@/lib/i18n/store-locale'
import { tenantRepository } from '@/lib/repositories'
import { loadMessages } from '@/lib/i18n/load-messages'
import { recordI18nError } from '@/lib/i18n/telemetry'
import { getCurrentSession } from '@/lib/services/auth.service'

/**
 * Configuração do next-intl por request.
 *
 * Deliberadamente NÃO usamos `createMiddleware`, `defineRouting` nem os
 * wrappers de navegação da biblioteca: o `proxy.ts` já é o middleware do
 * sistema e carrega roteamento por host, CSP com nonce e a guarda do /admin.
 * Aqui só consumimos o locale que ele resolveu.
 */
export default getRequestConfig(async () => {
  const requestHeaders = await headers()

  const fromEdge = requestHeaders.get(LOCALE_HEADER)

  /*
   * Nível 1: o idioma veio do PREFIXO DA URL, e aí ninguém mais opina.
   *
   * Sem esta guarda, a preferência da conta venceria — e uma lojista com o
   * painel em inglês abriria `/produtos` da própria vitrine em inglês,
   * enquanto o cliente brasileiro vê português. A prévia mentiria justamente
   * para quem precisa conferi-la. Pior: `/es/produtos` mandado a um cliente
   * abriria no idioma de QUEM CLICOU, e o link deixaria de significar o que
   * diz.
   */
  const pinned = requestHeaders.get(LOCALE_PINNED_HEADER) === '1'

  /*
   * Nível 2 da cadeia (ver `lib/i18n/resolve-locale`): a preferência da CONTA
   * vence o cookie e o Accept-Language que o edge resolveu. É escolha durável
   * e atravessa dispositivos; o cookie é escolha de sessão neste navegador.
   *
   * Vem do JWT, então não custa consulta ao banco. Sessão ausente (vitrine,
   * visitante) simplesmente cai no que o edge decidiu.
   */
  const session = pinned ? null : await getCurrentSession().catch(() => null)
  const fromAccount = session?.locale

  const chosen: Locale = isSupportedLocale(fromAccount)
    ? fromAccount
    : isSupportedLocale(fromEdge)
      ? fromEdge
      : DEFAULT_LOCALE

  /*
   * Nível 3: na vitrine, a escolha INFERIDA (conta, cookie, Accept-Language)
   * só vale se a LOJA fala o idioma — ver `clampToStoreLocales`. O prefixo da
   * URL continua mandando (nível 1): é um pedido explícito, e o link
   * `/en/...` precisa significar o que diz. Leitura cacheada por host (a
   * mesma do layout); falha na API = idioma escolhido, nunca tela quebrada.
   */
  const host = requestHeaders.get('x-forwarded-host') ?? requestHeaders.get('host')
  const pathname = requestHeaders.get(PATHNAME_HEADER) ?? ''
  const locale: Locale =
    !pinned && host && isStorefrontRequest(pathname, host)
      ? clampToStoreLocales(
          chosen,
          normalizeStoreLocales(
            (await tenantRepository.currentCached(host).catch(() => null))?.locales,
          ),
        )
      : chosen

  return {
    locale,
    messages: await loadMessages(locale),

    /**
     * Falha de tradução é TELEMETRIA, nunca exceção.
     *
     * A vitrine é a receita do lojista: uma chave faltando no checkout não
     * pode virar tela branca. Em desenvolvimento e no CI, ao contrário,
     * lançamos alto — lá é bug para corrigir agora.
     */
    onError(error) {
      if (process.env.NODE_ENV !== 'production') throw error
      recordI18nError(error.code, error.message)
    },

    /**
     * O que aparece na tela quando falta a chave: A CHAVE COMPLETA.
     *
     * Feio de propósito. O último segmento seria mais bonito e inútil —
     * dezenas de namespaces têm `title`, `save`, `cancel`. Com a chave inteira,
     * quem vê o buraco copia da tela e cola na busca do painel de tradução, e
     * traduz sem depender de um desenvolvedor.
     */
    getMessageFallback({ key, namespace }) {
      return namespace ? `${namespace}.${key}` : key
    },
  }
})

export { IntlErrorCode }
