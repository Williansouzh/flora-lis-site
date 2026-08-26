import { fireEvent, render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Locale, StoreLocales } from '@/types/i18n'
import { LOCALE_COOKIE } from '@/lib/i18n/resolve-locale'
import { LocaleProvider } from './locale-context'
import { LocaleSwitcher, type LocaleSwitcherLabels } from './locale-switcher'

let pathname = '/produtos'
vi.mock('next/navigation', () => ({ usePathname: () => pathname }))

const assign = vi.fn()

const LABELS: LocaleSwitcherLabels = {
  language: 'Idioma',
  names: {
    'pt-BR': { short: 'PT', full: 'Português (Brasil)' },
    'en-US': { short: 'EN', full: 'Inglês (EUA)' },
    'es-419': { short: 'ES', full: 'Espanhol (América Latina)' },
  },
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

/** Abre a lista e devolve a opção pedida. */
function open(name: RegExp) {
  fireEvent.click(screen.getByRole('button', { expanded: false }))
  return screen.getByRole('option', { name })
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

  /*
   * A lista fechada é o estado normal: no header ela cobriria a navegação, e
   * trocar de idioma é decisão que se toma uma vez, ao chegar.
   */
  it('começa fechado, mostrando só o idioma atual', () => {
    mount('pt-BR', bilingue)

    expect(screen.getByRole('button')).toHaveAttribute('aria-expanded', 'false')
    expect(screen.queryByRole('listbox')).toBeNull()
  })

  it('abre a lista com um item por idioma da loja', () => {
    mount('pt-BR', bilingue)
    fireEvent.click(screen.getByRole('button'))

    expect(screen.getByRole('listbox')).toBeInTheDocument()
    expect(screen.getAllByRole('option')).toHaveLength(2)
    expect(
      screen.getByRole('option', { name: /Português/ }),
    ).toBeInTheDocument()
    expect(screen.queryByRole('option', { name: /Espanhol/ })).toBeNull()
  })

  /*
   * O nome vai POR EXTENSO na lista. `ES` só é reconhecível para quem já lê
   * espanhol — e quem procura o próprio idioma numa vitrine em português é
   * exatamente quem não lê o idioma da página.
   */
  it('nomeia o idioma por extenso na lista', () => {
    mount('pt-BR', bilingue)
    fireEvent.click(screen.getByRole('button'))

    expect(screen.getByRole('option', { name: /Inglês \(EUA\)/ })).toBeVisible()
  })

  it('marca o idioma ativo como selecionado', () => {
    mount('en-US', bilingue)
    fireEvent.click(screen.getByRole('button'))

    expect(screen.getByRole('option', { name: /Inglês/ })).toHaveAttribute(
      'aria-selected',
      'true',
    )
    expect(screen.getByRole('option', { name: /Português/ })).toHaveAttribute(
      'aria-selected',
      'false',
    )
  })

  /* O botão fechado precisa dizer QUAL idioma está ativo, não só "Idioma". */
  it('anuncia o idioma atual no rótulo do botão', () => {
    mount('en-US', bilingue)
    expect(
      screen.getByRole('button', { name: 'Idioma: Inglês (EUA)' }),
    ).toBeInTheDocument()
  })

  /*
   * Navegação DURA, e não `router.push`. O texto da vitrine desce embutido no
   * payload RSC e o router guarda esse payload por rota — um push traria de
   * volta segmentos já visitados no idioma antigo, e a página ficaria metade
   * em cada língua.
   */
  it('recarrega a página no caminho do novo idioma', () => {
    mount('pt-BR', bilingue)
    fireEvent.click(open(/Inglês/))
    expect(assign).toHaveBeenCalledWith('/en/produtos')
  })

  it('volta ao caminho sem prefixo no idioma padrão', () => {
    pathname = '/en/produtos'
    mount('en-US', bilingue)
    fireEvent.click(open(/Português/))
    expect(assign).toHaveBeenCalledWith('/produtos')
  })

  it('não navega ao escolher o idioma já ativo', () => {
    mount('pt-BR', bilingue)
    fireEvent.click(open(/Português/))

    expect(assign).not.toHaveBeenCalled()
    expect(screen.queryByRole('listbox')).toBeNull()
  })

  /*
   * O cookie é para a PRÓXIMA visita, quando o visitante chegar pela raiz sem
   * prefixo. A URL é que manda nesta navegação — por isso os dois são escritos.
   */
  it('grava a escolha no cookie', () => {
    mount('pt-BR', bilingue)
    fireEvent.click(open(/Inglês/))
    expect(document.cookie).toContain(`${LOCALE_COOKIE}=en-US`)
  })

  it('fecha no Escape', () => {
    mount('pt-BR', bilingue)
    fireEvent.click(screen.getByRole('button'))
    fireEvent.keyDown(document, { key: 'Escape' })

    expect(screen.queryByRole('listbox')).toBeNull()
  })

  /*
   * `pointerdown` e não `click`: clicar num link fora do menu dispara a
   * navegação antes do `click` do documento, e o menu ficaria aberto por cima
   * da página nova.
   */
  it('fecha ao apontar para fora', () => {
    mount('pt-BR', bilingue)
    fireEvent.click(screen.getByRole('button'))
    fireEvent.pointerDown(document.body)

    expect(screen.queryByRole('listbox')).toBeNull()
  })
})
