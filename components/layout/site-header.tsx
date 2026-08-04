'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useEffect, useState, useSyncExternalStore } from 'react'
import { Menu, Search, ShoppingBag, User, X } from 'lucide-react'
import { cn } from '@/lib/utils'
import { STORE_NAME } from '@/lib/constants'
import { SmartImage } from '@/components/ui/smart-image'
import { selectTotalItems, useCartStore } from '@/store/cart-store'
import type {
  HeaderLogoPosition,
  HeaderStyle,
  StickyHeaderMode,
} from '@/types/settings'

const NAV_LINKS = [
  { href: '/', label: 'Início' },
  { href: '/produtos', label: 'Coleções' },
  { href: '/pedido-personalizado', label: 'Monte sua cesta' },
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
  /** Alinhamento do logo/nome (painel Aparência). */
  logoPosition?: HeaderLogoPosition
  /**
   * Preferência da loja para o fundo da barra. `solid` desliga a sobreposição
   * transparente mesmo sobre um banner escuro — é a escolha de quem quer a
   * navegação sempre legível em vez do efeito de imersão.
   */
  headerStyle?: HeaderStyle
  /**
   * `on` (padrão): a barra fica FIXA no topo e acompanha a rolagem. `off`: a
   * barra vive no fluxo normal e some conforme a página desce — nesse caso ela
   * é sempre sólida (não há foto atrás para justificar a transparência).
   */
  sticky?: StickyHeaderMode
}

export function SiteHeader({
  storeName = STORE_NAME,
  logoUrl,
  tagline,
  overDarkHero = false,
  logoPosition = 'left',
  headerStyle = 'transparent',
  sticky = 'on',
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
   * Barra transparente só onde há foto escura atrás dela: topo da home, com um
   * banner escuro, antes de rolar — e apenas se a loja não pediu barra sólida.
   * Em qualquer outro caso ela é sólida.
   */
  const isSticky = sticky !== 'off'
  // Sem barra fixa não há foto passando por trás dela, então a transparência
  // sobre o hero não se aplica — a barra é sempre sólida no modo `off`.
  const overHero =
    isSticky &&
    headerStyle === 'transparent' &&
    overDarkHero &&
    pathname === '/' &&
    !scrolled &&
    !mobileOpen
  const solid = !overHero
  const centered = logoPosition === 'center'

  return (
    <header
      className={cn(
        'z-50 transition-all duration-[600ms] ease-editorial',
        isSticky ? 'fixed inset-x-0 top-0' : 'relative',
        solid
          ? 'border-b border-border/60 bg-creme/92 py-4 backdrop-blur-[20px]'
          : 'border-b border-transparent py-6',
      )}
    >
      {/*
        Logo centralizado vira uma grade de três colunas para que ele fique no
        centro ÓTICO da barra — com flex + justify-between ele só ficaria
        centralizado por acidente, quando nav e ações tivessem a mesma largura.
        A ordem do DOM (marca → navegação → ações) é preservada nos dois
        arranjos; quem muda de lugar é a coluna, via `order`.
      */}
      <div
        className={cn(
          'mx-auto max-w-7xl items-center gap-6 px-6 md:px-12',
          centered ? 'grid grid-cols-[1fr_auto_1fr]' : 'flex justify-between',
        )}
      >
        {logoUrl ? (
          <Link
            href="/"
            className={cn(
              'relative block h-11 w-36',
              centered && 'order-2 justify-self-center',
            )}
            aria-label={storeName}
          >
            <SmartImage
              src={logoUrl}
              alt={storeName}
              fill
              sizes="144px"
              className={cn(
                'object-contain',
                centered ? 'object-center' : 'object-left',
              )}
            />
          </Link>
        ) : (
          <Link
            href="/"
            className={cn(
              'flex flex-col gap-1 leading-none',
              centered && 'order-2 items-center justify-self-center text-center',
            )}
          >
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

        <nav
          className={cn(
            'hidden items-center gap-10 md:flex',
            centered && 'order-1 justify-self-start',
          )}
          aria-label="Principal"
        >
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
            centered && 'order-3 justify-self-end',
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
