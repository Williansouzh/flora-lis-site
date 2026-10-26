import type { Metadata } from 'next'
import { cookieNotice } from '@/lib/i18n/server-labels'
import { serverLabels } from '@/lib/i18n/server-labels'

/** Textos do header — ele é client e não pode resolvê-los. */
const NAV_KEYS = [
  'templates',
  'pricing',
  'signUp',
  'main',
  'menu',
  'signIn',
] as const
import type { ReactNode } from 'react'
import { PlatformFooter } from '@/components/platform/platform-footer'
import { PlatformHeader } from '@/components/platform/platform-header'
import { CookieConsent } from '@/components/site/cookie-consent'
import { PLATFORM_BASE } from '@/lib/platform-host'

/**
 * Site de vendas do SaaS. Layout DELIBERADAMENTE separado do `(site)`:
 *
 * - não injeta `StoreThemeStyle` — aqui a marca é da plataforma, não de uma
 *   floricultura, e herdar as cores de um cliente seria absurdo;
 * - não tem carrinho, WhatsApp da loja nem faixa de anúncio;
 * - não consulta o tenant, então continua de pé mesmo que a API de lojas
 *   esteja fora.
 *
 * As páginas vivem sob `/plataforma`, mas o visitante nunca vê esse prefixo: o
 * `proxy.ts` reescreve a partir da raiz do domínio da plataforma.
 */
export const metadata: Metadata = {
  title: {
    default: 'Floruna — a plataforma para floriculturas',
    template: '%s · Floruna',
  },
  description:
    'Monte a loja virtual da sua floricultura: catálogo, pedidos com Pix, entrega por CEP e painel completo. Grátis para começar.',
}

export default async function PlatformLayout({
  children,
}: {
  children: ReactNode
}) {
  const navLabels = await serverLabels('platform.nav', NAV_KEYS)
  return (
    <div className="platform-shell flex min-h-dvh flex-col">
      <a
        href="#conteudo"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[60] focus:bg-background focus:px-4 focus:py-3 focus:text-sm focus:text-texto"
      >
        Ir para o conteúdo
      </a>
      <PlatformHeader base={PLATFORM_BASE} labels={navLabels} />
      <main id="conteudo" className="flex-1 pt-[4.75rem] md:pt-[5.625rem]">
        {children}
      </main>
      <PlatformFooter />
      <CookieConsent noticeLabel={await cookieNotice()} />
    </div>
  )
}
