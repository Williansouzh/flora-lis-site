import { fireEvent, render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Locale, StoreLocales } from '@/types/i18n'
import { LOCALE_COOKIE } from '@/lib/i18n/resolve-locale'
import { LocaleProvider } from './locale-context'
import { LocaleSwitcher } from './locale-switcher'

let pathname = '/produtos'
vi.mock('next/navigation', () => ({ usePathname: () => pathname }))

const assign = vi.fn()

const LABELS: Record<Locale, string> = {
  'pt-BR': 'PT',
  'en-US': 'EN',
  'es-419': 'ES',
}

function mount(locale: Locale, store: StoreLocales) {
  return render(
    <LocaleProvider locale={locale} store={store}>
      <LocaleSwitcher labels={LABELS} />
    </LocaleProvider>,
  )
}

const bilingue: StoreLocales = {
  default: 'pt-BR',
  supported: ['pt-BR', 'en-US'],
}

beforeEach(() => {
  pathname = '/produtos'
  assign.mockClear()
  document.cookie = `${LOCALE_COOKIE}=; max-age=0; path=/`
  vi.stubGlobal('location', {
    assign,
    protocol: 'https:',
    href: 'https://loja.test/produtos',
  })
})

describe('LocaleSwitcher', () => {
  /*
   * Quase toda loja é monolíngue. Um seletor com uma opção é ruído justamente
   * no header, onde cada elemento disputa espaço com carrinho e busca.
   */
  it('some quando a loja fala um idioma só', () => {
    const { container } = mount('pt-BR', {
      default: 'pt-BR',
      supported: ['pt-BR'],
    })
    expect(container).toBeEmptyDOMElement()
  })

  it('mostra um botão por idioma da loja', () => {
    mount('pt-BR', bilingue)
    expect(screen.getByRole('button', { name: 'PT' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'EN' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'ES' })).toBeNull()
  })

  it('marca o idioma ativo para leitor de tela', () => {
    mount('en-US', bilingue)
    expect(screen.getByRole('button', { name: 'EN' })).toHaveAttribute(
      'aria-current',
      'true',
    )
    expect(screen.getByRole('button', { name: 'PT' })).not.toHaveAttribute(
      'aria-current',
    )
  })

  /*
   * Navegação DURA, e não `router.push`. O texto da vitrine desce embutido no
   * payload RSC e o router guarda esse payload por rota — um push traria de
   * volta segmentos já visitados no idioma antigo, e a página ficaria metade
   * em cada língua.
   */
  it('recarrega a página no caminho do novo idioma', () => {
    mount('pt-BR', bilingue)
    fireEvent.click(screen.getByRole('button', { name: 'EN' }))
    expect(assign).toHaveBeenCalledWith('/en/produtos')
  })

  it('volta ao caminho sem prefixo no idioma padrão', () => {
    pathname = '/en/produtos'
    mount('en-US', bilingue)
    fireEvent.click(screen.getByRole('button', { name: 'PT' }))
    expect(assign).toHaveBeenCalledWith('/produtos')
  })

  it('não faz nada ao clicar no idioma já ativo', () => {
    mount('pt-BR', bilingue)
    fireEvent.click(screen.getByRole('button', { name: 'PT' }))
    expect(assign).not.toHaveBeenCalled()
  })

  /*
   * O cookie é para a PRÓXIMA visita, quando o visitante chegar pela raiz sem
   * prefixo. A URL é que manda nesta navegação — por isso os dois são escritos.
   */
  it('grava a escolha no cookie', () => {
    mount('pt-BR', bilingue)
    fireEvent.click(screen.getByRole('button', { name: 'EN' }))
    expect(document.cookie).toContain(`${LOCALE_COOKIE}=en-US`)
  })
})
