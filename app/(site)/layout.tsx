import type { Metadata } from 'next'
import type { ReactNode } from 'react'
import { SiteHeader } from '@/components/layout/site-header'
import { SiteFooter } from '@/components/layout/site-footer'
import { CartDrawer } from '@/components/cart/cart-drawer'
import { WhatsAppButton } from '@/components/site/whatsapp-button'
import { CookieConsent } from '@/components/site/cookie-consent'
import { StoreThemeStyle } from '@/components/site/store-theme-style'
import { settingsRepository, tenantRepository } from '@/lib/repositories'
import { STORE_NAME } from '@/lib/constants'

/** Título/OG/favicon por loja — sobrepõe o metadata estático do layout raiz. */
export async function generateMetadata(): Promise<Metadata> {
  const [store, settings] = await Promise.all([
    tenantRepository.current().catch(() => null),
    settingsRepository.get().catch(() => null),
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
  const [settings, store] = await Promise.all([
    settingsRepository.get().catch(() => null),
    tenantRepository.current().catch(() => null),
  ])

  const storeName = store?.name ?? STORE_NAME
  const theme = settings?.theme
  const announcement = theme?.announcementText?.trim()

  return (
    <div className="flex min-h-dvh flex-col">
      <StoreThemeStyle theme={theme} />
      {/* Salta a navegação: primeiro alvo do Tab, visível só quando focado. */}
      <a
        href="#conteudo"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[60] focus:bg-vinho focus:px-5 focus:py-3 focus:text-[0.6875rem] focus:uppercase focus:tracking-[0.15em] focus:text-creme"
      >
        Ir para o conteúdo
      </a>
      {announcement && (
        <p className="bg-vinho px-4 py-2 text-center text-sm text-primary-foreground">
          {announcement}
        </p>
      )}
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
      <main id="conteudo" className="flex-1 pt-24">
        {children}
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
