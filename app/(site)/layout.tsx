import type { Metadata } from 'next'
import type { ReactNode } from 'react'
import { SiteHeader } from '@/components/layout/site-header'
import { SiteFooter } from '@/components/layout/site-footer'
import { CartDrawer } from '@/components/cart/cart-drawer'
import { WhatsAppButton } from '@/components/site/whatsapp-button'
import { CookieConsent } from '@/components/site/cookie-consent'
import { StoreThemeStyle } from '@/components/site/store-theme-style'
import { AnnouncementBar } from '@/components/site/announcement-bar'
import { RouteTransition } from '@/components/layout/route-transition'
import {
  campaignRepository,
  settingsRepository,
  tenantRepository,
} from '@/lib/repositories'
import { getTenantHost } from '@/lib/api/public-cache'
import { STORE_NAME } from '@/lib/constants'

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
      template: `%s · ${store.name}`,
    },
    openGraph: { title: `${store.name} — Floricultura` },
    ...(faviconUrl ? { icons: { icon: faviconUrl } } : {}),
  }
}

export default async function SiteLayout({ children }: { children: ReactNode }) {
  const host = await getTenantHost()
  const [settings, store, active] = await Promise.all([
    settingsRepository.getCached(host).catch(() => null),
    tenantRepository.currentCached(host).catch(() => null),
    campaignRepository.activeCached(host).catch(() => null),
  ])

  const storeName = store?.name ?? STORE_NAME
  const theme = settings?.theme
  const campaign = active?.campaign ?? null

  // A campanha ativa veste a faixa e o accent; sem campanha, vale o tema.
  const announcement =
    campaign?.announcementText?.trim() || theme?.announcementText?.trim() || ''
  const countdownTo =
    campaign?.showCountdown && campaign?.endsAt ? campaign.endsAt : undefined
  const accentOverride = campaign?.accentColor || undefined

  return (
    <div className="flex min-h-dvh flex-col">
      <StoreThemeStyle theme={theme} accentOverride={accentOverride} />
      {/* Salta a navegação: primeiro alvo do Tab, visível só quando focado. */}
      <a
        href="#conteudo"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[60] focus:bg-vinho focus:px-5 focus:py-3 focus:text-[0.6875rem] focus:uppercase focus:tracking-[0.15em] focus:text-creme"
      >
        Ir para o conteúdo
      </a>
      <AnnouncementBar
        text={announcement}
        countdownTo={countdownTo}
        bg={theme?.announcementBg}
      />
      <SiteHeader
        storeName={storeName}
        logoUrl={theme?.logoUrl}
        tagline={theme?.tagline}
        overDarkHero={theme?.heroStyle === 'imersivo'}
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

      <main id="conteudo" className="flex-1 pt-24">
        <RouteTransition>{children}</RouteTransition>
      </main>
      <SiteFooter
        storeName={storeName}
        tagline={theme?.tagline}
        instagramUrl={theme?.instagramUrl}
        facebookUrl={theme?.facebookUrl}
        whatsappNumber={settings?.whatsappNumber}
        hours={theme?.footerHours}
        address={theme?.footerAddress}
      />
      <CartDrawer />
      <WhatsAppButton number={settings?.whatsappNumber} />
      <CookieConsent />
    </div>
  )
}
