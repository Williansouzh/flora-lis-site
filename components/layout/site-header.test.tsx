import { render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { LocaleProvider } from '@/components/i18n/locale-context'
import type { SiteHeaderLabels } from '@/lib/i18n/header-keys'
import type { StoreLocales } from '@/types/i18n'
import { SiteHeader } from './site-header'

let pathname = '/'
vi.mock('next/navigation', () => ({ usePathname: () => pathname }))
vi.mock('@/components/ui/smart-image', () => ({
  // eslint-disable-next-line @next/next/no-img-element
  SmartImage: ({ src, alt }: { src: string; alt: string }) => <img src={src} alt={alt} />,
}))

const labels = {
  nav: { home: 'Início', products: 'Produtos', customOrder: 'Sob encomenda', events: 'Eventos', about: 'Sobre', account: 'Conta' },
  mainNav: 'Principal',
  mobileNav: 'Menu',
  search: 'Buscar',
  openCart: 'Abrir carrinho',
  openCartOne: '1 item',
  openCartOther: '{count} itens',
  openMenu: 'Abrir menu',
  closeMenu: 'Fechar menu',
  language: 'Idioma',
  localeNames: {},
} as unknown as SiteHeaderLabels

const store: StoreLocales = { default: 'pt-BR', supported: ['pt-BR'] } as StoreLocales

function mount(props: Partial<React.ComponentProps<typeof SiteHeader>> = {}) {
  return render(
    <LocaleProvider locale="pt-BR" store={store}>
      <SiteHeader labels={labels} storeName="Verde Flora" {...props} />
    </LocaleProvider>,
  )
}

beforeEach(() => {
  pathname = '/'
})

describe('SiteHeader brand', () => {
  it('auto: uses the logo when there is one, with the store name as its alt text', () => {
    mount({ logoUrl: '/logo.webp' })
    expect(screen.getByAltText('Verde Flora')).toBeInTheDocument()
    expect(screen.queryByText('Verde Flora')).not.toBeInTheDocument()
  })

  it('auto: falls back to the store name without a logo', () => {
    mount()
    expect(screen.getByText('Verde Flora')).toBeInTheDocument()
  })

  it('name: shows only the name even with a logo', () => {
    mount({ logoUrl: '/logo.webp', brandDisplay: 'name' })
    expect(screen.getByText('Verde Flora')).toBeInTheDocument()
    expect(document.querySelector('img')).toBeNull()
  })

  it('both: shows the logo next to the name', () => {
    mount({ logoUrl: '/logo.webp', brandDisplay: 'both' })
    expect(screen.getByText('Verde Flora')).toBeInTheDocument()
    expect(document.querySelector('img')).not.toBeNull()
  })

  it('logo without an uploaded image falls back to the name', () => {
    mount({ brandDisplay: 'logo' })
    expect(screen.getByText('Verde Flora')).toBeInTheDocument()
  })
})

describe('SiteHeader transparency', () => {
  const header = () => document.querySelector('header') as HTMLElement

  it('fixed header: transparent over a dark hero at the top of the home', () => {
    mount({ overDarkHero: true, headerStyle: 'transparent', sticky: 'on' })
    expect(header().className).toContain('fixed')
    expect(header().className).toContain('border-transparent')
  })

  it('header not fixed: still transparent, floating over the banner instead of in flow', () => {
    mount({ overDarkHero: true, headerStyle: 'transparent', sticky: 'off' })
    expect(header().className).toContain('absolute')
    expect(header().className).toContain('border-transparent')
  })

  it('floating header hangs from a zero-height anchor, so it sits below the announcement bar', () => {
    mount({ overDarkHero: true, headerStyle: 'transparent', sticky: 'off' })
    const anchor = header().parentElement!
    expect(anchor.className).toContain('relative')
    expect(anchor.className).toContain('h-0')
  })

  it('header not fixed on another page: solid and in the normal flow', () => {
    pathname = '/produtos'
    mount({ overDarkHero: true, headerStyle: 'transparent', sticky: 'off' })
    expect(header().className).toContain('relative')
    expect(header().className).not.toContain('border-transparent')
  })

  it('solid style stays solid over a dark hero', () => {
    mount({ overDarkHero: true, headerStyle: 'solid', sticky: 'off' })
    expect(header().className).toContain('relative')
    expect(header().className).not.toContain('border-transparent')
  })

  it('light hero never turns the bar transparent', () => {
    mount({ overDarkHero: false, headerStyle: 'transparent', sticky: 'on' })
    expect(header().className).not.toContain('border-transparent')
  })
})
