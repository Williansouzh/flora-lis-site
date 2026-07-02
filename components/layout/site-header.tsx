'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useEffect, useState } from 'react'
import { Menu, ShoppingBag, User, X } from 'lucide-react'
import { cn } from '@/lib/utils'
import { STORE_NAME } from '@/lib/constants'
import { SmartImage } from '@/components/ui/smart-image'
import { selectTotalItems, useCartStore } from '@/store/cart-store'

const NAV_LINKS = [
  { href: '/', label: 'Início' },
  { href: '/produtos', label: 'Produtos' },
  { href: '/eventos', label: 'Eventos' },
  { href: '/sobre', label: 'Sobre' },
]

interface SiteHeaderProps {
  storeName?: string
  logoUrl?: string
}

export function SiteHeader({ storeName = STORE_NAME, logoUrl }: SiteHeaderProps) {
  const pathname = usePathname()
  const [mobileOpen, setMobileOpen] = useState(false)
  const [mounted, setMounted] = useState(false)

  const totalItems = useCartStore(selectTotalItems)
  const openCart = useCartStore((s) => s.openCart)

  useEffect(() => setMounted(true), [])
  useEffect(() => setMobileOpen(false), [pathname])

  return (
    <header className="sticky top-0 z-40 border-b border-border/70 bg-creme/85 backdrop-blur-md">
      <div className="mx-auto flex h-20 max-w-6xl items-center justify-between gap-4 px-4 md:px-6">
        {logoUrl ? (
          <Link href="/" className="relative block h-14 w-40" aria-label={storeName}>
            <SmartImage
              src={logoUrl}
              alt={storeName}
              fill
              sizes="160px"
              className="object-contain object-left"
            />
          </Link>
        ) : (
          <Link href="/" className="flex flex-col leading-none">
            <span className="font-heading text-2xl font-semibold tracking-tight text-vinho md:text-3xl">
              {storeName}
            </span>
            <span className="text-[0.65rem] uppercase tracking-[0.3em] text-dourado">
              Floricultura
            </span>
          </Link>
        )}

        <nav className="hidden items-center gap-8 md:flex" aria-label="Principal">
          {NAV_LINKS.map((link) => {
            const active =
              link.href === '/'
                ? pathname === '/'
                : pathname.startsWith(link.href)
            return (
              <Link
                key={link.href}
                href={link.href}
                className={cn(
                  'relative text-sm font-medium text-texto transition-colors hover:text-vinho',
                  active && 'text-vinho',
                )}
              >
                {link.label}
                {active && (
                  <span className="absolute -bottom-1.5 left-0 h-px w-full bg-dourado" />
                )}
              </Link>
            )
          })}
        </nav>

        <div className="flex items-center gap-2">
          <Link
            href="/conta"
            className="inline-flex size-11 items-center justify-center rounded-full text-vinho transition-colors hover:bg-rosa-suave"
            aria-label="Minha conta"
          >
            <User className="size-5" />
          </Link>
          <button
            type="button"
            onClick={openCart}
            className="relative inline-flex size-11 items-center justify-center rounded-full text-vinho transition-colors hover:bg-rosa-suave"
            aria-label="Abrir carrinho"
          >
            <ShoppingBag className="size-5" />
            {mounted && totalItems > 0 && (
              <span className="absolute -right-0.5 -top-0.5 flex size-5 items-center justify-center rounded-full bg-vinho text-[0.65rem] font-bold text-primary-foreground">
                {totalItems}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setMobileOpen((v) => !v)}
            className="inline-flex size-11 items-center justify-center rounded-full text-vinho transition-colors hover:bg-rosa-suave md:hidden"
            aria-label={mobileOpen ? 'Fechar menu' : 'Abrir menu'}
            aria-expanded={mobileOpen}
          >
            {mobileOpen ? <X className="size-5" /> : <Menu className="size-5" />}
          </button>
        </div>
      </div>

      {mobileOpen && (
        <nav
          className="border-t border-border bg-creme md:hidden"
          aria-label="Navegação mobile"
        >
          <ul className="mx-auto flex max-w-6xl flex-col px-4 py-2">
            {NAV_LINKS.map((link) => (
              <li key={link.href}>
                <Link
                  href={link.href}
                  className="block rounded-lg px-2 py-3 text-base font-medium text-texto hover:bg-rosa-suave hover:text-vinho"
                >
                  {link.label}
                </Link>
              </li>
            ))}
            <li>
              <Link
                href="/conta"
                className="block rounded-lg px-2 py-3 text-base font-medium text-texto hover:bg-rosa-suave hover:text-vinho"
              >
                Minha conta
              </Link>
            </li>
          </ul>
        </nav>
      )}
    </header>
  )
}
