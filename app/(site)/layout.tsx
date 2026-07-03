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

/** Título/OG por loja — sobrepõe o metadata estático do layout raiz. */
export async function generateMetadata(): Promise<Metadata> {
  const store = await tenantRepository.current().catch(() => null)
  if (!store) return {}
  return {
    title: {
      default: `${store.name} — Floricultura`,
      template: `%s · ${store.name}`,
    },
    openGraph: { title: `${store.name} — Floricultura` },
  }
}

export default async function SiteLayout({ children }: { children: ReactNode }) {
  const [settings, store] = await Promise.all([
    settingsRepository.get().catch(() => null),
    tenantRepository.current().catch(() => null),
  ])

  const storeName = store?.name ?? STORE_NAME
  const theme = settings?.theme

  return (
    <div className="flex min-h-dvh flex-col">
      <StoreThemeStyle theme={theme} />
      <SiteHeader storeName={storeName} logoUrl={theme?.logoUrl} />
      <main className="flex-1">{children}</main>
      <SiteFooter
        storeName={storeName}
        tagline={theme?.tagline}
        instagramUrl={theme?.instagramUrl}
        whatsappNumber={settings?.whatsappNumber}
      />
      <CartDrawer />
      <WhatsAppButton number={settings?.whatsappNumber} />
      <CookieConsent />
    </div>
  )
}
