'use client'

import { useEffect, useState } from 'react'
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
   * link ativo pelo pathname e abre o menu do celular), e um `useTranslations`
   * aqui traria o runtime ICU para a primeira página que um lojista em
   * potencial abre — ADR-0010.
   */
  labels: Labels<
    'templates' | 'pricing' | 'signUp' | 'main' | 'menu' | 'signIn'
  >
}) {
  const pathname = usePathname()
  // Guarda EM QUE página o menu foi aberto: navegar o fecha sem efeito
  // nenhum, porque o header sobrevive à troca de página.
  const [openedAt, setOpenedAt] = useState<string | null>(null)
  const open = openedAt === pathname

  useEffect(() => {
    if (!open) return
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') setOpenedAt(null)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open])

  return (
    <header className="fixed inset-x-0 top-0 z-50 border-b border-border bg-background">
      <div className="relative mx-auto flex min-h-[4.75rem] max-w-7xl items-center justify-between gap-6 px-5 md:min-h-[5.625rem] md:px-12">
        <Link
          href={base || '/'}
          className="font-heading text-[1.875rem] font-medium leading-none tracking-[-0.06em] text-vinho md:text-[2.125rem]"
        >
          {PLATFORM_NAME.toLowerCase()}
        </Link>

        <button
          type="button"
          aria-expanded={open}
          aria-controls="platform-nav"
          onClick={() => setOpenedAt(open ? null : pathname)}
          className="min-h-11 rounded-[var(--radius)] border border-border px-3 text-sm md:hidden"
        >
          {labels.menu}
        </button>

        <nav
          id="platform-nav"
          aria-label={labels.main}
          className={cn(
            'items-center gap-8 text-sm',
            // Celular: painel sob o header, aberto pelo botão.
            'absolute inset-x-0 top-full z-50 flex-col items-stretch gap-2 border-b border-border bg-background px-5 py-4 shadow-lg',
            open ? 'flex' : 'hidden',
            'md:static md:flex md:flex-row md:items-center md:gap-8 md:border-0 md:p-0 md:shadow-none',
          )}
        >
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
                  'py-2.5 text-texto underline-offset-[5px] transition-colors hover:text-vinho hover:underline md:py-0',
                  active && 'text-vinho underline',
                )}
              >
                {labels[link.key]}
              </Link>
            )
          })}

          <Link
            href="/admin/login"
            className="inline-flex min-h-12 items-center justify-center rounded-[var(--radius)] border border-vinho px-5 font-semibold text-vinho transition-colors hover:bg-vinho hover:text-primary-foreground"
          >
            {labels.signIn}
          </Link>
        </nav>
      </div>
    </header>
  )
}
