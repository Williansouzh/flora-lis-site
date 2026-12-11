import {fireEvent, screen} from '@testing-library/react'
import { renderWithIntl } from '@/lib/i18n/test-utils'
import ptBR from '@/messages/pt-BR'
import { describe, expect, it, vi } from 'vitest'
import {
  HERO_STYLES,
  type StoreTheme,
} from '@/types/settings'
import {
  CardHoverPicker,
  CardStylePicker,
  CollectionsLayoutPicker,
  ContentDensityPicker,
  HeaderStylePicker,
  HeroStylePicker,
  ProductGridDensityPicker,
  ProductImageRatioPicker,
  StickyHeaderPicker,
  StoriesLayoutPicker,
  paletteOf,
} from './layout-pickers'

const palette = { primary: '#111111', accent: '#cc9900', background: '#ffffff' }

function clickLabel(label: string) {
  const button = screen.getByText(label).closest('button')
  expect(button).not.toBeNull()
  fireEvent.click(button!)
}

describe('layout picker primitives', () => {
  it('derives a complete palette with safe defaults', () => {
    expect(paletteOf({ primaryColor: '', accentColor: '', backgroundColor: '' } as StoreTheme))
      .toEqual({ primary: '#5c1a2a', accent: '#b8956a', background: '#f3ede4' })
    expect(paletteOf({ primaryColor: '#1', accentColor: '#2', backgroundColor: '#3' } as StoreTheme))
      .toEqual({ primary: '#1', accent: '#2', background: '#3' })
  })
})

describe('storefront structural pickers', () => {
  it('renders every hero wireframe and selects a style', () => {
    const onChange = vi.fn()
    renderWithIntl(<HeroStylePicker value="padrao" palette={palette} onChange={onChange} />)
    // Contagem derivada da lista: um layout novo sem wireframe quebra aqui,
    // em vez de passar despercebido atrás de um número escrito à mão.
    expect(screen.getAllByRole('radio')).toHaveLength(HERO_STYLES.length)
    for (const style of HERO_STYLES) {
      expect(screen.getByText(ptBR.theme.heroStyle[style])).toBeInTheDocument()
    }
    clickLabel(ptBR.theme.heroStyle.imersivo)
    expect(onChange).toHaveBeenCalledWith('imersivo')
  })

  it('selects grid, header and card alternatives', () => {
    const grid = vi.fn(), logo = vi.fn(), header = vi.fn(), card = vi.fn(), brand = vi.fn()
    const { rerender } = renderWithIntl(<ProductGridDensityPicker value="3" palette={palette} onChange={grid} />)
    clickLabel(ptBR.theme.productGridColumn['4'])
    expect(grid).toHaveBeenCalledWith('4')

    rerender(<HeaderStylePicker logoPosition="left" headerStyle="transparent" brandDisplay="auto" palette={palette}
      onChangeLogoPosition={logo} onChangeHeaderStyle={header} onChangeBrandDisplay={brand} />)
    clickLabel(ptBR.theme.headerLogoPosition.center)
    clickLabel(ptBR.theme.headerStyle.solid)
    expect(logo).toHaveBeenCalledWith('center')
    expect(header).toHaveBeenCalledWith('solid')
    clickLabel(ptBR.theme.headerBrand.both)
    expect(brand).toHaveBeenCalledWith('both')

    rerender(<CardStylePicker value="clean" palette={palette} onChange={card} />)
    clickLabel(ptBR.theme.productCardStyle.editorial)
    expect(card).toHaveBeenCalledWith('editorial')
  })
})

describe('storefront content pickers', () => {
  it('selects density and image ratio', () => {
    const density = vi.fn(), ratio = vi.fn()
    const { rerender } = renderWithIntl(<ContentDensityPicker value="balanced" palette={palette} onChange={density} />)
    clickLabel(ptBR.theme.contentDensity.compact)
    expect(density).toHaveBeenCalledWith('compact')
    rerender(<ProductImageRatioPicker value="portrait45" palette={palette} onChange={ratio} />)
    clickLabel(ptBR.theme.productImageRatio.square)
    expect(ratio).toHaveBeenCalledWith('square')
  })

  it('selects stories and collections layouts', () => {
    const stories = vi.fn(), collections = vi.fn()
    const { rerender } = renderWithIntl(<StoriesLayoutPicker value="carousel" palette={palette} onChange={stories} />)
    clickLabel(ptBR.theme.storiesLayout.marquee)
    expect(stories).toHaveBeenCalledWith('marquee')
    rerender(<CollectionsLayoutPicker value="grid" palette={palette} onChange={collections} />)
    clickLabel(ptBR.theme.collectionsLayout.accordion)
    expect(collections).toHaveBeenCalledWith('accordion')
  })

  it('selects hover and sticky-header behavior', () => {
    const hover = vi.fn(), sticky = vi.fn()
    const { rerender } = renderWithIntl(<CardHoverPicker value="zoom" palette={palette} onChange={hover} />)
    clickLabel(ptBR.theme.cardHover.overlay)
    expect(hover).toHaveBeenCalledWith('overlay')
    rerender(<StickyHeaderPicker value="on" palette={palette} onChange={sticky} />)
    clickLabel(ptBR.theme.stickyHeader.off)
    expect(sticky).toHaveBeenCalledWith('off')
  })
})
