'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useEffect, useState, useSyncExternalStore } from 'react'
import { Menu, Search, ShoppingBag, User, X } from 'lucide-react'
import { cn } from '@/lib/utils'
import { STORE_NAME } from '@/lib/constants'
import { SmartImage } from '@/components/ui/smart-image'
import { selectTotalItems, useCartStore } from '@/store/cart-store'

const NAV_LINKS = [
  { href: '/', label: 'Início' },
  { href: '/produtos', label: 'Coleções' },
  { href: '/eventos', label: 'Eventos' },
  { href: '/sobre', label: 'Sobre' },
]

/** Distância (px) a partir da qual a barra ganha fundo e encolhe. */
const SCROLL_THRESHOLD = 80

/*
 * Detecção de hidratação sem setState em efeito: o snapshot do servidor é
 * `false` e o do cliente é `true` — o React troca sozinho após montar.
 */
const emptySubscribe = () => () => {}
const useMounted = () =>
  useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false,
  )

interface SiteHeaderProps {
  storeName?: string
  logoUrl?: string
  /** Linha sob o nome da loja (do painel Aparência). */
  tagline?: string
  /**
   * A home desta loja abre com o banner escuro em tela cheia. Só nesse caso a
   * barra pode ficar transparente com texto claro no topo — com o banner claro
   * ("padrão"), texto creme sobre fundo creme seria invisível.
   */
  overDarkHero?: boolean
}

export function SiteHeader({
  storeName = STORE_NAME,
  logoUrl,
  tagline,
  overDarkHero = false,
}: SiteHeaderProps) {
  const pathname = usePathname()
  const [mobileOpen, setMobileOpen] = useState(false)
  const [scrolled, setScrolled] = useState(false)
  const mounted = useMounted()

  const totalItems = useCartStore(selectTotalItems)
  const openCart = useCartStore((s) => s.openCart)

  // Fecha o menu ao navegar. Derivado do pathname durante o render (o padrão
  // recomendado) em vez de um efeito que chamaria setState em cascata.
  const [lastPath, setLastPath] = useState(pathname)
  if (lastPath !== pathname) {
    setLastPath(pathname)
    if (mobileOpen) setMobileOpen(false)
  }

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > SCROLL_THRESHOLD)
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  /*
   * Barra transparente só onde há foto escura atrás dela: topo da home, com o
   * banner imersivo, antes de rolar. Em qualquer outro caso ela é sólida.
   */
  const overHero = overDarkHero && pathname === '/' && !scrolled && !mobileOpen
  const solid = !overHero

  return (
    <header
      className={cn(
        'fixed inset-x-0 top-0 z-50 transition-all duration-[600ms] ease-editorial',
        solid
          ? 'border-b border-border/60 bg-creme/92 py-4 backdrop-blur-[20px]'
          : 'border-b border-transparent py-6',
      )}
    >
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-6 px-6 md:px-12">
        {logoUrl ? (
          <Link href="/" className="relative block h-11 w-36" aria-label={storeName}>
            <SmartImage
              src={logoUrl}
              alt={storeName}
              fill
              sizes="144px"
              className="object-contain object-left"
            />
          </Link>
        ) : (
          <Link href="/" className="flex flex-col gap-1 leading-none">
            <span
              className={cn(
                'font-heading text-[1.375rem] font-light tracking-tight transition-colors duration-500 ease-editorial',
                solid ? 'text-vinho' : 'text-creme',
              )}
            >
              {storeName}
            </span>
            <span
              className={cn(
                'text-[0.4375rem] font-medium uppercase tracking-[0.5em] transition-colors duration-500 ease-editorial',
                solid ? 'text-texto-suave' : 'text-dourado-claro',
              )}
            >
              {tagline?.trim() || 'Floricultura artesanal'}
            </span>
          </Link>
        )}

        <nav className="hidden items-center gap-10 md:flex" aria-label="Principal">
          {NAV_LINKS.map((link) => {
            const active =
              link.href === '/' ? pathname === '/' : pathname.startsWith(link.href)
            return (
              <Link
                key={link.href}
                href={link.href}
                aria-current={active ? 'page' : undefined}
                className={cn(
                  'link-underline text-[0.6875rem] uppercase tracking-[0.15em] transition-colors duration-300 ease-editorial',
                  solid
                    ? 'text-texto hover:text-vinho'
                    : 'text-creme/80 hover:text-creme',
                  active && (solid ? 'text-vinho' : 'text-creme'),
                )}
              >
                {link.label}
              </Link>
            )
          })}
        </nav>

        <div
          className={cn(
            'flex items-center gap-1 transition-colors duration-500 ease-editorial',
            solid ? 'text-vinho' : 'text-creme',
          )}
        >
          <Link
            href="/produtos"
            className="inline-flex size-11 items-center justify-center transition-opacity duration-300 ease-editorial hover:opacity-60"
            aria-label="Buscar produtos"
          >
            <Search className="size-[1.125rem]" strokeWidth={1.5} />
          </Link>
          <Link
            href="/conta"
            className="inline-flex size-11 items-center justify-center transition-opacity duration-300 ease-editorial hover:opacity-60"
            aria-label="Minha conta"
          >
            <User className="size-[1.125rem]" strokeWidth={1.5} />
          </Link>
          <button
            type="button"
            onClick={openCart}
            className="relative inline-flex size-11 items-center justify-center transition-opacity duration-300 ease-editorial hover:opacity-60"
            aria-label={
              mounted && totalItems > 0
                ? `Abrir carrinho (${totalItems} ${totalItems === 1 ? 'item' : 'itens'})`
                : 'Abrir carrinho'
            }
          >
            <ShoppingBag className="size-[1.125rem]" strokeWidth={1.5} />
            {mounted && totalItems > 0 && (
              <span
                aria-hidden
                className="absolute right-2.5 top-2.5 size-1.5 rounded-full bg-vinho ring-2 ring-creme"
              />
            )}
          </button>

          <button
            type="button"
            onClick={() => setMobileOpen((v) => !v)}
            className="inline-flex size-11 items-center justify-center transition-opacity duration-300 ease-editorial hover:opacity-60 md:hidden"
            aria-label={mobileOpen ? 'Fechar menu' : 'Abrir menu'}
            aria-expanded={mobileOpen}
          >
            {mobileOpen ? (
              <X className="size-[1.125rem]" strokeWidth={1.5} />
            ) : (
              <Menu className="size-[1.125rem]" strokeWidth={1.5} />
            )}
          </button>
        </div>
      </div>

      {mobileOpen && (
        <nav
          className="border-t border-border bg-creme md:hidden"
          aria-label="Navegação mobile"
        >
          <ul className="mx-auto flex max-w-7xl flex-col px-6 py-4">
            {[...NAV_LINKS, { href: '/conta', label: 'Minha conta' }].map((link) => (
              <li key={link.href}>
                <Link
                  href={link.href}
                  className="block py-4 text-[0.6875rem] uppercase tracking-[0.15em] text-texto transition-colors duration-300 ease-editorial hover:text-vinho"
                >
                  {link.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      )}
    </header>
  )
}
