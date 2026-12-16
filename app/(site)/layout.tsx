import type { Metadata } from 'next'
import { cookieNotice } from '@/lib/i18n/server-labels'
import { Suspense, type ReactNode } from 'react'
import { SiteHeader } from '@/components/layout/site-header'
import { SiteFooter } from '@/components/layout/site-footer'
import { CartDrawer } from '@/components/cart/cart-drawer'
import { WhatsAppButton } from '@/components/site/whatsapp-button'
import { CookieConsent } from '@/components/site/cookie-consent'
import { StoreThemeStyle } from '@/components/site/store-theme-style'
import { DraftPreviewBanner } from '@/components/site/draft-preview-banner'
import { StoreComingSoon } from '@/components/site/store-coming-soon'
import { requireAdminSession } from '@/lib/services/auth.service'
import { AnnouncementBar } from '@/components/site/announcement-bar'
import { RouteTransition } from '@/components/layout/route-transition'
import { PageLoader } from '@/components/site/page-loader'
import {
  campaignRepository,
  settingsRepository,
  tenantRepository,
} from '@/lib/repositories'
import { getTenantHost } from '@/lib/api/public-cache'
import { platformOriginFor } from '@/lib/platform-host'
import { STORE_NAME } from '@/lib/constants'
import { flowerHeaderOverDark, isFlowerStyle } from '@/lib/flower-theme'
import { HERO_STYLE_UNDER_HEADER, layoutValue } from '@/types/settings'
import { loadingValue } from '@/types/loading'
import { getLocale } from 'next-intl/server'
import {
  DEFAULT_LOCALE,
  isSupportedLocale,
  normalizeStoreLocales,
} from '@/types/i18n'
import {
  serverLabels,
  siteFooterLabels,
  siteHeaderLabels,
} from '@/lib/i18n/server-labels'
import { CART_KEYS } from '@/lib/i18n/cart-labels'
import { LocaleProvider } from '@/components/i18n/locale-context'
import { headers } from 'next/headers'
import { localePath } from '@/lib/i18n/locale-path'
import { getBaseUrl } from '@/lib/utils/base-url'
import { PATHNAME_HEADER } from '@/lib/i18n/resolve-locale'
import type { Locale, StoreLocales } from '@/types/i18n'

// A vitrine is selected by the request host. It must never be statically
// reused between loja-a.localhost and loja-b.localhost.
export const dynamic = 'force-dynamic'
export const revalidate = 0

/** Título/OG/favicon por loja — sobrepõe o metadata estático do layout raiz. */
export async function generateMetadata(): Promise<Metadata> {
  const host = await getTenantHost()
  const [store, settings] = await Promise.all([
    tenantRepository.currentCached(host).catch(() => null),
    settingsRepository.getCached(host).catch(() => null),
  ])
  if (!store) return {}
  const faviconUrl = settings?.theme?.faviconUrl?.trim()
  return {
    title: {
      default: `${store.name} — Floricultura`,
      // `absolute` ignora o `%s · Floruna` do layout raiz: o nome da plataforma
      // não deve aparecer no título da home de uma loja de cliente.
      absolute: `${store.name} — Floricultura`,
      template: `%s · ${store.name}`,
    },
    openGraph: { title: `${store.name} — Floricultura` },
    ...(faviconUrl ? { icons: { icon: faviconUrl } } : {}),
    ...(await hreflangAlternates(store.locales)),
  }
}

/**
 * `hreflang` das páginas da vitrine.
 *
 * É a razão de o idioma estar na URL e não só num cookie: sem URL própria por
 * idioma, o Google indexa uma versão só, e as outras duas não existem para
 * quem busca. Com os alternativos declarados, cada idioma entra no índice e o
 * buscador serve o certo conforme quem procura.
 *
 * A loja MONOLÍNGUE não declara nada. Anunciar um alternativo que devolve
 * exatamente o mesmo português conta como conteúdo duplicado — pior do que
 * ficar calado.
 *
 * As URLs são ABSOLUTAS de propósito. A especificação de `hreflang` do Google
 * não aceita caminho relativo: `/en/produtos` é simplesmente ignorado, e o
 * prefixo na URL — que é a razão de a vitrine ter prefixo em vez de só cookie
 * — deixaria de render SEO nenhum. `getBaseUrl()` resolve o host de QUEM está
 * acessando, porque cada loja vive no seu próprio domínio.
 */
async function hreflangAlternates(
  locales: StoreLocales,
): Promise<Pick<Metadata, 'alternates'>> {
  if (locales.supported.length < 2) return {}

  const [headerList, baseUrl] = await Promise.all([headers(), getBaseUrl()])
  const path = headerList.get(PATHNAME_HEADER) ?? '/'
  const absolute = (locale: Locale) => `${baseUrl}${localePath(path, locale)}`

  return {
    alternates: {
      canonical: absolute(locales.default),
      languages: {
        ...Object.fromEntries(
          locales.supported.map((locale) => [locale, absolute(locale)]),
        ),
        /*
         * `x-default` aponta para o idioma da loja, não para o inglês: é a
         * versão que o Google serve a quem ele não sabe classificar, e a loja
         * é brasileira.
         */
        'x-default': absolute(locales.default),
      },
    },
  }
}

export default async function SiteLayout({
  children,
}: {
  children: ReactNode
}) {
  const host = await getTenantHost()
  const nonce = (await headers()).get('x-nonce') ?? undefined
  const [settings, store, active] = await Promise.all([
    settingsRepository.getCached(host).catch(() => null),
    tenantRepository.currentCached(host).catch(() => null),
    campaignRepository.activeCached(host).catch(() => null),
  ])

  const storeName = store?.name ?? STORE_NAME

  /*
   * `getLocale()` devolve o que o `i18n/request.ts` resolveu — a cadeia
   * inteira, incluindo o prefixo da URL. Não é o mesmo que o padrão da loja:
   * um visitante em `/en/produtos` está em inglês numa loja cujo padrão é
   * português.
   */
  const resolved = await getLocale()
  const locale = isSupportedLocale(resolved) ? resolved : DEFAULT_LOCALE
  const storeLocales = normalizeStoreLocales(store?.locales)
  const [headerLabels, footerLabels, cartLabels, whatsappLabels] =
    await Promise.all([
      siteHeaderLabels(storeLocales.supported),
      siteFooterLabels(storeName),
      serverLabels('orders.cart', CART_KEYS),
      serverLabels('storefront.whatsapp', ['label'] as const),
    ])

  // Gate de go-live: loja em RASCUNHO (resolvida, mas não publicada) mostra
  // "em preparação" no lugar da vitrine. Fail-open de propósito: só esconde
  // quando `live` é EXPLICITAMENTE false. Se o tenant não resolveu (store null)
  // ou o payload veio sem `live` (API antiga/erro transitório), NÃO bloqueia —
  // tirar uma loja no ar do ar por um erro seria pior que o problema.
  // O dono logado enxerga a vitrine (com aviso de prévia); os demais, "em preparação".
  const draftPreview =
    store?.live === false ? Boolean(await requireAdminSession()) : false
  if (store && store.live === false && !draftPreview) {
    return <StoreComingSoon storeName={storeName} />
  }

  const theme = settings?.theme
  const campaign = active?.campaign ?? null

  // A campanha ativa veste a faixa e o accent; sem campanha, vale o tema.
  const announcement =
    campaign?.announcementText?.trim() || theme?.announcementText?.trim() || ''
  const countdownTo =
    campaign?.showCountdown && campaign?.endsAt ? campaign.endsAt : undefined
  const accentOverride = campaign?.accentColor || undefined
  /*
   * A campanha ativa troca o banner da home, então também decide a barra. Nos
   * estilos "em flor" a barra depende da COR da paleta (fundo escuro → texto
   * claro), não do nome do estilo.
   */
  const homeStyle = isFlowerStyle(campaign?.layout)
    ? campaign.layout
    : (theme?.heroStyle ?? 'imersivo')
  const isDarkHero = isFlowerStyle(homeStyle)
    ? flowerHeaderOverDark(homeStyle, campaign?.accentColor || theme?.primaryColor)
    : (HERO_STYLE_UNDER_HEADER[homeStyle] ?? false)

  /*
   * Grade e acabamento dos cards viajam como ATRIBUTOS no contêiner da vitrine,
   * não como props. O card de produto aparece em home, coleções, busca,
   * relacionados e campanha — passar prop por todos esses caminhos obrigaria
   * cada página a buscar as settings só para repassá-las. As regras vivem em
   * `globals.css`, junto do resto do design system.
   */
  const gridColumns = layoutValue(theme, 'productGridColumns')
  const cardStyle = layoutValue(theme, 'productCardStyle')
  const density = layoutValue(theme, 'contentDensity')
  const showPageLoader = loadingValue(theme, 'pageLoaderEnabled') === 'on'

  /*
   * A vitrine NÃO monta NextIntlClientProvider — de propósito.
   *
   * O provider é ele próprio um client component: montá-lo aqui coloca o
   * runtime ICU (~11,7 KB gzip) no bundle de TODO visitante de TODA loja,
   * inclusive das monolíngues, que são quase todas (ADR-0010). Contra um teto
   * de 440 KB que existe para proteger Core Web Vitals, é a troca errada.
   *
   * Em vez disso o texto é resolvido no SERVIDOR e desce como prop até os
   * client components que precisam dele — ver `lib/i18n/server-labels`. O
   * painel faz o oposto (sessão autenticada, sem CWV em jogo, ~80 KB de
   * folga) e usa o provider à vontade.
   *
   * Ao ativar um segundo idioma numa loja, vale reavaliar: aí o runtime no
   * cliente passa a pagar por si.
   *
   * O `LocaleProvider` abaixo NÃO é o do next-intl e não muda esse cálculo:
   * carrega dois valores (o idioma ativo e os da loja), não um catálogo. É o
   * que permite ao header montar o seletor e aos links preservarem o prefixo.
   */

  return (
    <LocaleProvider locale={locale} store={storeLocales}>
      <div
        className="flex min-h-dvh flex-col"
        data-store-slug={store?.slug ?? 'flora-lis'}
        data-grid-cols={gridColumns}
        data-card-style={cardStyle}
        data-density={density}
        data-img-ratio={layoutValue(theme, 'productImageRatio')}
        data-sticky-header={layoutValue(theme, 'stickyHeader')}
        data-card-hover={layoutValue(theme, 'cardHover')}
        data-motion={layoutValue(theme, 'motion')}
        data-skeleton={loadingValue(theme, 'skeletonEnabled')}
      >
        <StoreThemeStyle
          theme={theme}
          accentOverride={accentOverride}
          nonce={nonce}
        />
        {/* Salta a navegação: primeiro alvo do Tab, visível só quando focado. */}
        <a
          href="#conteudo"
          className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[60] focus:bg-vinho focus:px-5 focus:py-3 focus:text-micro focus:uppercase focus:tracking-caps focus:text-creme"
        >
          Ir para o conteúdo
        </a>
        {draftPreview ? <DraftPreviewBanner /> : null}
        <AnnouncementBar
          text={announcement}
          countdownTo={countdownTo}
          bg={theme?.announcementBg}
        />
        <SiteHeader
          labels={headerLabels}
          storeName={storeName}
          logoUrl={theme?.logoUrl}
          brandDisplay={theme?.headerBrand}
          tagline={theme?.tagline}
          overDarkHero={isDarkHero}
          logoPosition={layoutValue(theme, 'headerLogoPosition')}
          headerStyle={layoutValue(theme, 'headerStyle')}
          sticky={layoutValue(theme, 'stickyHeader')}
        />
        {/*
        O cabeçalho é fixo, então o conteúdo precisa começar abaixo dele. O hero
        imersivo desfaz esse respiro com `-mt-24` e passa POR BAIXO da barra
        transparente — por isso o padding vive aqui, e não em cada página.
      */}
        {/*
        Indicador de progresso: linha de 1px na borda direita. Decorativo
        (aria-hidden) e sem JS — a barra é preenchida por scroll-driven
        animation nativa; onde não há suporte, some.
      */}
        <div
          aria-hidden
          className="scroll-progress pointer-events-none fixed right-6 top-1/2 z-30 hidden h-24 w-px -translate-y-1/2 bg-texto/10 lg:block"
        >
          <span className="scroll-progress__fill block h-full w-full bg-vinho" />
        </div>

        {/*
        A fronteira de Suspense é o que dá à loja um estado de espera entre
        páginas — o router do Next usa o `fallback` mais próximo acima do
        segmento que está trocando. Fica aqui, e não num `loading.tsx`, porque
        o loader precisa do tema da loja e `loading.tsx` não pode ser async.
        Loja que desligou o recurso não ganha fronteira nenhuma: sem o
        `<Suspense>`, a navegação volta ao comportamento anterior.
      */}
        <main id="conteudo" className="flex-1 pt-24">
          {showPageLoader ? (
            <Suspense fallback={<PageLoader theme={theme} />}>
              <RouteTransition>{children}</RouteTransition>
            </Suspense>
          ) : (
            <RouteTransition>{children}</RouteTransition>
          )}
        </main>
        <SiteFooter
          labels={footerLabels}
          storeName={storeName}
          tagline={theme?.tagline}
          instagramUrl={theme?.instagramUrl}
          facebookUrl={theme?.facebookUrl}
          whatsappNumber={settings?.whatsappNumber}
          hours={theme?.footerHours}
          address={theme?.footerAddress}
          verified={store?.verified}
          platformUrl={platformOriginFor(host)}
        />
        <CartDrawer labels={cartLabels} />
        <WhatsAppButton
          number={settings?.whatsappNumber}
          label={whatsappLabels.label}
        />
        <CookieConsent noticeLabel={await cookieNotice()} />
      </div>
    </LocaleProvider>
  )
}
