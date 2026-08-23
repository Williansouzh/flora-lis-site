import {fireEvent, screen} from '@testing-library/react'
import { renderWithIntl } from '@/lib/i18n/test-utils'
import { describe, expect, it, vi } from 'vitest'
import type { HomeSection } from '@/types/settings'
import { DEFAULT_THEME } from './use-appearance'
import { AppearanceIdentitySections } from './appearance-identity-sections'
import { AppearanceContentSections } from './appearance-content-sections'

describe('AppearanceIdentitySections', () => {
  it('renders all visual configuration groups and patches text', () => {
    const patchTheme = vi.fn()
    renderWithIntl(<AppearanceIdentitySections theme={DEFAULT_THEME} patchTheme={patchTheme} />)
    for (const heading of ['Cores da loja', 'Tipografia e estilo', 'Marca', 'Banner principal (hero)', 'Layout da vitrine']) {
      expect(screen.getByRole('heading', { name: heading })).toBeInTheDocument()
    }
    fireEvent.change(screen.getByLabelText('Frase da loja'), { target: { value: 'Flores com afeto' } })
    expect(patchTheme).toHaveBeenCalledWith({ tagline: 'Flores com afeto' })
  })

  it('explains the image-free minimal hero', () => {
    renderWithIntl(<AppearanceIdentitySections theme={{ ...DEFAULT_THEME, heroStyle: 'minimal' }} patchTheme={vi.fn()} />)
    expect(screen.getByText(/não usa foto/)).toBeInTheDocument()
    expect(screen.queryByText('Imagem do banner')).not.toBeInTheDocument()
  })

  it('keeps banner upload available for photographic heroes', () => {
    renderWithIntl(<AppearanceIdentitySections theme={{ ...DEFAULT_THEME, heroStyle: 'imersivo' }} patchTheme={vi.fn()} />)
    expect(screen.getByText('Imagem do banner')).toBeInTheDocument()
  })
})

describe('AppearanceContentSections', () => {
  const sections: HomeSection[] = [{ key: 'hero', enabled: true }]
  const baseProps = {
    sections, moveSection: vi.fn(), reorderSection: vi.fn(), toggleSection: vi.fn(),
  }

  it('patches social and editorial content', () => {
    const patchTheme = vi.fn()
    renderWithIntl(<AppearanceContentSections {...baseProps} theme={DEFAULT_THEME} patchTheme={patchTheme} />)
    fireEvent.change(screen.getByLabelText('Instagram'), { target: { value: 'https://instagram.com/flora' } })
    fireEvent.change(screen.getByLabelText('Frase de marca (manifesto)'), { target: { value: 'Manifesto' } })
    expect(patchTheme).toHaveBeenCalledWith({ instagramUrl: 'https://instagram.com/flora' })
    expect(patchTheme).toHaveBeenCalledWith({ manifestoText: 'Manifesto' })
  })

  it('expands sparse image arrays to their stable configured length', () => {
    const patchTheme = vi.fn()
    renderWithIntl(<AppearanceContentSections {...baseProps}
      theme={{ ...DEFAULT_THEME, collectionImages: ['old'] }} patchTheme={patchTheme} />)
    const romanceUrl = screen.getAllByPlaceholderText('ou informe uma URL: /images/exemplo.png')[0]
    fireEvent.change(romanceUrl, { target: { value: 'https://img.test/romance.jpg' } })
    expect(patchTheme).toHaveBeenCalledWith({ collectionImages: ['https://img.test/romance.jpg', '', ''] })
  })

  it('delegates accessible home-section toggling', () => {
    const toggleSection = vi.fn()
    renderWithIntl(<AppearanceContentSections {...baseProps} toggleSection={toggleSection}
      theme={DEFAULT_THEME} patchTheme={vi.fn()} />)
    fireEvent.click(screen.getByRole('button', { name: /Ocultar Banner principal/ }))
    expect(toggleSection).toHaveBeenCalledWith(0)
  })
})
