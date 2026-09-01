'use client'

import Link from 'next/link'
import type { Labels } from '@/lib/i18n/server-labels'
import { usePathname } from 'next/navigation'
import { cn } from '@/lib/utils'
import { PLATFORM_NAME } from '@/lib/platform-host'

/**
 * Cabeçalho do site de vendas. Os href são as URLs PÚBLICAS (`/precos`), não
 * os caminhos internos (`/plataforma/precos`) — o proxy reescreve a partir da
 * raiz, e linkar o caminho interno vazaria o prefixo na barra do navegador.
 */
const LINKS = [
  { href: '/templates', key: 'templates' },
  { href: '/precos', key: 'pricing' },
  { href: '/cadastro', key: 'signUp' },
] as const

/**
 * `base` vem do servidor porque `PLATFORM_ROOT_ENABLED` não é uma env pública.
 * Vazio quando a raiz já é a plataforma; "/plataforma" enquanto a virada não
 * foi ligada — senão os links levariam a 404 na raiz.
 */
export function PlatformHeader({
  base = '',
  labels,
}: {
  base?: string
  /**
   * Resolvidos no servidor pelo layout. Este componente é client (destaca o
   * link ativo pelo pathname), e um `useTranslations` aqui traria o runtime
   * ICU para a primeira página que um lojista em potencial abre — ADR-0010.
   */
  labels: Labels<'templates' | 'pricing' | 'signUp' | 'main'>
}) {
  const pathname = usePathname()

  return (
    <header className="fixed inset-x-0 top-0 z-50 border-b border-border/60 bg-creme/92 py-4 backdrop-blur-[20px]">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-6 px-6 md:px-12">
        <Link href={base || '/'} className="flex flex-col gap-1 leading-none">
          <span className="font-heading text-[1.375rem] font-light tracking-tight text-vinho">
            {PLATFORM_NAME}
          </span>
          <span className="text-[0.4375rem] font-medium uppercase tracking-[0.5em] text-pedra">
            Plataforma para floriculturas
          </span>
        </Link>

        <nav className="flex items-center gap-8" aria-label={labels.main}>
          {LINKS.map((link) => {
            // O pathname aqui é o INTERNO (/plataforma/precos), porque o
            // usePathname enxerga o destino do rewrite.
            const active = pathname.endsWith(link.href)
            return (
              <Link
                key={link.href}
                href={`${base}${link.href}`}
                aria-current={active ? 'page' : undefined}
                className={cn(
                  'link-underline hidden text-[0.6875rem] uppercase tracking-[0.15em] text-texto transition-colors duration-300 ease-editorial hover:text-vinho sm:inline-flex',
                  active && 'text-vinho',
                )}
              >
                {labels[link.key]}
              </Link>
            )
          })}

          <Link
            href="/admin/login"
            style={{ '--fill': 'var(--vinho-escuro)' } as React.CSSProperties}
            className="btn-fill bg-vinho px-6 py-3 text-[0.6875rem] uppercase tracking-[0.15em] text-primary-foreground transition-colors duration-500 ease-editorial"
          >
            Entrar
          </Link>
        </nav>
      </div>
    </header>
  )
}
