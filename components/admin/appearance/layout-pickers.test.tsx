import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import {
  CARD_HOVER_LABELS,
  COLLECTIONS_LAYOUT_LABELS,
  CONTENT_DENSITY_LABELS,
  HEADER_LOGO_POSITION_LABELS,
  HEADER_STYLE_LABELS,
  HERO_STYLES,
  HERO_STYLE_LABELS,
  PRODUCT_CARD_STYLE_LABELS,
  PRODUCT_GRID_COLUMN_LABELS,
  PRODUCT_IMAGE_RATIO_LABELS,
  STORIES_LAYOUT_LABELS,
  STICKY_HEADER_LABELS,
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
    render(<HeroStylePicker value="padrao" palette={palette} onChange={onChange} />)
    // Contagem derivada da lista: um layout novo sem wireframe quebra aqui,
    // em vez de passar despercebido atrás de um número escrito à mão.
    expect(screen.getAllByRole('radio')).toHaveLength(HERO_STYLES.length)
    for (const style of HERO_STYLES) {
      expect(screen.getByText(HERO_STYLE_LABELS[style])).toBeInTheDocument()
    }
    clickLabel(HERO_STYLE_LABELS.imersivo)
    expect(onChange).toHaveBeenCalledWith('imersivo')
  })

  it('selects grid, header and card alternatives', () => {
    const grid = vi.fn(), logo = vi.fn(), header = vi.fn(), card = vi.fn()
    const { rerender } = render(<ProductGridDensityPicker value="3" palette={palette} onChange={grid} />)
    clickLabel(PRODUCT_GRID_COLUMN_LABELS['4'])
    expect(grid).toHaveBeenCalledWith('4')

    rerender(<HeaderStylePicker logoPosition="left" headerStyle="transparent" palette={palette}
      onChangeLogoPosition={logo} onChangeHeaderStyle={header} />)
    clickLabel(HEADER_LOGO_POSITION_LABELS.center)
    clickLabel(HEADER_STYLE_LABELS.solid)
    expect(logo).toHaveBeenCalledWith('center')
    expect(header).toHaveBeenCalledWith('solid')

    rerender(<CardStylePicker value="clean" palette={palette} onChange={card} />)
    clickLabel(PRODUCT_CARD_STYLE_LABELS.editorial)
    expect(card).toHaveBeenCalledWith('editorial')
  })
})

describe('storefront content pickers', () => {
  it('selects density and image ratio', () => {
    const density = vi.fn(), ratio = vi.fn()
    const { rerender } = render(<ContentDensityPicker value="balanced" palette={palette} onChange={density} />)
    clickLabel(CONTENT_DENSITY_LABELS.compact)
    expect(density).toHaveBeenCalledWith('compact')
    rerender(<ProductImageRatioPicker value="portrait45" palette={palette} onChange={ratio} />)
    clickLabel(PRODUCT_IMAGE_RATIO_LABELS.square)
    expect(ratio).toHaveBeenCalledWith('square')
  })

  it('selects stories and collections layouts', () => {
    const stories = vi.fn(), collections = vi.fn()
    const { rerender } = render(<StoriesLayoutPicker value="carousel" palette={palette} onChange={stories} />)
    clickLabel(STORIES_LAYOUT_LABELS.marquee)
    expect(stories).toHaveBeenCalledWith('marquee')
    rerender(<CollectionsLayoutPicker value="grid" palette={palette} onChange={collections} />)
    clickLabel(COLLECTIONS_LAYOUT_LABELS.accordion)
    expect(collections).toHaveBeenCalledWith('accordion')
  })

  it('selects hover and sticky-header behavior', () => {
    const hover = vi.fn(), sticky = vi.fn()
    const { rerender } = render(<CardHoverPicker value="zoom" palette={palette} onChange={hover} />)
    clickLabel(CARD_HOVER_LABELS.overlay)
    expect(hover).toHaveBeenCalledWith('overlay')
    rerender(<StickyHeaderPicker value="on" palette={palette} onChange={sticky} />)
    clickLabel(STICKY_HEADER_LABELS.off)
    expect(sticky).toHaveBeenCalledWith('off')
  })
})
