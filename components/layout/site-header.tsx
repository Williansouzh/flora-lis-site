'use client'

import { usePathname } from 'next/navigation'
import { useEffect, useRef, useState } from 'react'
import { Menu, Search, ShoppingBag, User, X } from 'lucide-react'
import { cn } from '@/lib/utils'
import { STORE_NAME } from '@/lib/constants'
import { splitLocalePath } from '@/lib/i18n/locale-path'
import { plural } from '@/lib/i18n/plural'
import { useMounted } from '@/lib/use-mounted'
import { useLocale } from '@/components/i18n/locale-context'
import { LocaleLink } from '@/components/i18n/locale-link'
import { LocaleSwitcher } from '@/components/i18n/locale-switcher'
import { SmartImage } from '@/components/ui/smart-image'
import { selectTotalItems, useCartStore } from '@/store/cart-store'
import type {
  HeaderBrandDisplay,
  HeaderLogoPosition,
  HeaderStyle,
  StickyHeaderMode,
} from '@/types/settings'

/*
 * O rótulo virou CHAVE. O texto chega resolvido do servidor em `labels` — a
 * vitrine não monta o provider do next-intl (ADR-0010), então nenhum
 * componente de cliente daqui pode chamar `useTranslations`.
 */
const NAV_LINKS = [
  { href: '/', key: 'home' },
  { href: '/produtos', key: 'products' },
  { href: '/pedido-personalizado', key: 'customOrder' },
  { href: '/eventos', key: 'events' },
  { href: '/sobre', key: 'about' },
] as const

export type NavKey = (typeof NAV_LINKS)[number]['key'] | 'account'

export type { SiteHeaderLabels } from '@/lib/i18n/header-keys'
import type { SiteHeaderLabels } from '@/lib/i18n/header-keys'

/** Distância (px) a partir da qual a barra ganha fundo e encolhe. */
const SCROLL_THRESHOLD = 80

interface SiteHeaderProps {
  storeName?: string
  logoUrl?: string
  /**
   * O que a marca mostra: logo, nome ou os dois (painel Aparência). `auto`
   * mantém o comportamento histórico: logo se a loja tiver, senão o nome.
   */
  brandDisplay?: HeaderBrandDisplay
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
  /** Textos já traduzidos. Obrigatório: sem eles o header não teria o que dizer. */
  labels: SiteHeaderLabels
}

export function SiteHeader({
  storeName = STORE_NAME,
  logoUrl,
  brandDisplay = 'auto',
  tagline,
  overDarkHero = false,
  logoPosition = 'left',
  headerStyle = 'transparent',
  sticky = 'on',
  labels,
}: SiteHeaderProps) {
  const rawPathname = usePathname()
  const { locale } = useLocale()
  /*
   * O prefixo de idioma sai antes de qualquer comparação de rota. Sem isso, a
   * home em inglês (`/en`) não seria reconhecida como home, e a barra
   * transparente sobre o banner escuro simplesmente não aconteceria lá.
   */
  const pathname = splitLocalePath(rawPathname).pathname
  const [mobileOpen, setMobileOpen] = useState(false)
  const [scrolled, setScrolled] = useState(false)
  const headerRef = useRef<HTMLElement>(null)
  const menuButtonRef = useRef<HTMLButtonElement>(null)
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

  /*
   * Menu móvel aberto: Escape fecha (devolvendo o foco ao botão) e Tab/Shift+Tab
   * circulam só dentro do cabeçalho, sem escapar para a página por trás.
   */
  useEffect(() => {
    if (!mobileOpen) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setMobileOpen(false)
        menuButtonRef.current?.focus()
        return
      }
      if (event.key !== 'Tab') return
      const root = headerRef.current
      if (!root) return
      const items = Array.from(
        root.querySelectorAll<HTMLElement>('a[href], button:not([tabindex="-1"])'),
      ).filter((el) => el.offsetParent !== null)
      if (items.length === 0) return
      const first = items[0]
      const last = items[items.length - 1]
      const active = document.activeElement
      if (event.shiftKey && active === first) {
        event.preventDefault()
        last.focus()
      } else if (!event.shiftKey && active === last) {
        event.preventDefault()
        first.focus()
      }
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [mobileOpen])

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

  /*
   * Cabeçalho fixo com faixa de avisos: a faixa vive no fluxo, no mesmo topo, e
   * o cabeçalho `fixed top-0` a cobria. O `top` acompanha a faixa enquanto ela
   * está na tela (altura − rolagem) e chega a 0 quando ela sai. Escrito direto
   * no elemento: nada de setState a cada quadro de rolagem.
   */
  useEffect(() => {
    const el = headerRef.current
    if (!el || !isSticky) return
    const place = () => {
      const bar = document.querySelector<HTMLElement>('[data-announcement-bar]')
      const offset = bar ? Math.max(0, bar.offsetHeight - window.scrollY) : 0
      el.style.top = offset ? `${offset}px` : ''
    }
    place()
    window.addEventListener('scroll', place, { passive: true })
    window.addEventListener('resize', place)
    return () => {
      window.removeEventListener('scroll', place)
      window.removeEventListener('resize', place)
    }
  }, [isSticky])
  /*
   * Banner escuro por baixo da barra: no topo da home, só se a loja pediu barra
   * transparente. Com a barra fixa, ela acompanha a rolagem e vira sólida ao
   * descer. Sem a barra fixa ela flutua sobre o banner (fora do fluxo, ver o
   * CSS `data-sticky-header='off'`) e vai embora junto com ele ao rolar — por
   * isso não depende de `scrolled`. Em qualquer outra página ela é sólida.
   */
  const overDarkHeroTop =
    headerStyle === 'transparent' && overDarkHero && pathname === '/'
  const overHero = overDarkHeroTop && !mobileOpen && (!isSticky || !scrolled)
  const solid = !overHero
  const centered = logoPosition === 'center'
  // `logo` sem imagem cai no nome: marca vazia deixaria a barra sem identidade.
  const hasLogo = Boolean(logoUrl)
  const showLogo = hasLogo && brandDisplay !== 'name'
  const showName = brandDisplay === 'name' || brandDisplay === 'both' || !hasLogo

  const bar = (
    <header
      ref={headerRef}
      className={cn(
        'z-50 transition-[background-color,border-color,padding,backdrop-filter] duration-[600ms] ease-editorial',
        isSticky
          ? 'fixed inset-x-0 top-0'
          : overDarkHeroTop
            ? 'absolute inset-x-0 top-0'
            : 'relative',
        solid
          ? 'border-b border-border/60 bg-creme py-3 md:py-4'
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
          // No celular a navegação some e sobram só o nome e os ícones: a
          // grade de três colunas espremia o nome numa coluna de uma palavra.
          centered
            ? 'flex justify-between md:grid md:grid-cols-[1fr_auto_1fr]'
            : 'flex justify-between',
        )}
      >
        <LocaleLink
          href="/"
          className={cn(
            'flex min-w-0 items-center gap-3',
            centered && 'order-2 md:justify-self-center',
          )}
          aria-label={showName ? undefined : storeName}
        >
          {showLogo && (
            <span
              className={cn(
                'relative block h-11 shrink-0',
                // Logo + nome: caixa quadrada (o nome ocupa o resto da barra).
                showName ? 'w-11' : 'w-36',
              )}
            >
              <SmartImage
                src={logoUrl as string}
                alt={showName ? '' : storeName}
                fill
                sizes="144px"
                // No celular o logo fica à esquerda mesmo com a marca
                // centralizada no desktop: centralizado dentro da caixa de
                // 144px ele aparecia solto, longe da borda.
                className={cn(
                  'object-contain',
                  centered && !showName
                    ? 'object-left md:object-center'
                    : 'object-left',
                )}
              />
            </span>
          )}
          {showName && (
            <span
              className={cn(
                'flex min-w-0 flex-col gap-1 leading-none',
                centered && !showLogo && 'md:items-center md:text-center',
              )}
            >
              <span
                className={cn(
                  'truncate font-heading text-[1.125rem] font-light tracking-tight transition-colors duration-500 ease-editorial md:text-[1.375rem]',
                  solid ? 'text-vinho' : 'text-creme',
                )}
              >
                {storeName}
              </span>
              <span
                className={cn(
                  'truncate text-[0.5625rem] font-medium uppercase tracking-[0.4em] transition-colors duration-500 ease-editorial',
                  // Corpo de 7px: o `texto-suave` dava 3,9:1 sobre o fundo do
                  // cabeçalho (abaixo dos 4,5:1 da WCAG AA).
                  solid ? 'text-texto/75' : 'text-dourado-claro',
                )}
              >
                {tagline?.trim() || 'Floricultura artesanal'}
              </span>
            </span>
          )}
        </LocaleLink>

        <nav
          className={cn(
            'hidden items-center md:flex',
            // Centralizado, a navegação divide a barra com o logo: o respiro
            // largo quebrava "Monte sua cesta" em duas linhas.
            centered ? 'order-1 gap-6 justify-self-start lg:gap-8' : 'gap-10',
          )}
          aria-label={labels.mainNav}
        >
          {NAV_LINKS.map((link) => {
            const active =
              link.href === '/'
                ? pathname === '/'
                : pathname.startsWith(link.href)
            return (
              <LocaleLink
                key={link.href}
                href={link.href}
                aria-current={active ? 'page' : undefined}
                className={cn(
                  'link-underline whitespace-nowrap text-micro uppercase tracking-caps transition-colors duration-300 ease-editorial',
                  solid
                    ? 'text-texto hover:text-vinho'
                    : 'text-creme/80 hover:text-creme',
                  active && (solid ? 'text-vinho' : 'text-creme'),
                )}
              >
                {labels.nav[link.key]}
              </LocaleLink>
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
          {/*
            Some sozinho na loja monolíngue — ver `LocaleSwitcher`. Fica antes
            da busca porque é escolha de contexto, não ação: quem troca de
            idioma faz isso uma vez, ao chegar, e depois nunca mais olha aqui.
          */}
          <LocaleSwitcher
            labels={{ language: labels.language, names: labels.localeNames }}
            className="mr-1"
          />
          <LocaleLink
            href="/produtos"
            className="inline-flex size-11 items-center justify-center transition-opacity duration-300 ease-editorial hover:opacity-60"
            aria-label={labels.search}
          >
            <Search className="size-[1.125rem]" strokeWidth={1.5} />
          </LocaleLink>
          <LocaleLink
            href="/conta"
            className="hidden size-11 items-center justify-center transition-opacity duration-300 ease-editorial hover:opacity-60 md:inline-flex"
            aria-label={labels.nav.account}
          >
            <User className="size-[1.125rem]" strokeWidth={1.5} />
          </LocaleLink>
          <button
            type="button"
            onClick={openCart}
            className="relative inline-flex size-11 items-center justify-center transition-opacity duration-300 ease-editorial hover:opacity-60"
            aria-label={
              mounted && totalItems > 0
                ? plural(locale, totalItems, {
                    one: labels.openCartOne,
                    other: labels.openCartOther,
                  })
                : labels.openCart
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
            ref={menuButtonRef}
            onClick={() => setMobileOpen((v) => !v)}
            className="inline-flex size-11 items-center justify-center transition-opacity duration-300 ease-editorial hover:opacity-60 md:hidden"
            aria-label={mobileOpen ? labels.closeMenu : labels.openMenu}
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
        <>
          <button
            type="button"
            aria-label={labels.closeMenu}
            onClick={() => setMobileOpen(false)}
            className="fixed inset-0 top-full z-40 bg-tinta/40 md:hidden"
          />
          <nav
            className="relative z-50 max-h-[calc(100dvh-4.5rem)] overflow-y-auto overscroll-contain border-t border-border bg-creme md:hidden"
            aria-label={labels.mobileNav}
          >
            <ul className="mx-auto flex max-w-7xl flex-col px-6 py-4">
              {[...NAV_LINKS, { href: '/conta', key: 'account' as const }].map(
                (link) => (
                  <li key={link.href}>
                    <LocaleLink
                      href={link.href}
                      onClick={() => setMobileOpen(false)}
                      className="block min-h-12 py-4 text-xs uppercase tracking-caps text-texto transition-colors duration-300 ease-editorial hover:text-vinho"
                    >
                      {labels.nav[link.key]}
                    </LocaleLink>
                  </li>
                ),
              )}
            </ul>
          </nav>
        </>
      )}
    </header>
  )

  /*
   * Flutuando sobre o banner (sem cabeçalho fixo): `absolute top-0` sozinho
   * ancora no TOPO DA PÁGINA e ignora a faixa de aviso, que fica antes dele no
   * fluxo — a marca caía em cima da faixa. A ponte de altura zero ancora a
   * barra logo abaixo da faixa, e o banner (`margin-top: 0` no CSS) começa ali.
   */
  return !isSticky && overDarkHeroTop ? (
    <div className="relative z-50 h-0">{bar}</div>
  ) : (
    bar
  )
}
