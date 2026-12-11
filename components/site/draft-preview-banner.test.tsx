import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { DraftPreviewBanner } from './draft-preview-banner'

describe('DraftPreviewBanner', () => {
  it('avisa que é prévia e leva ao painel para publicar', () => {
    render(<DraftPreviewBanner />)
    expect(screen.getByRole('status').textContent).toMatch(/não foi publicada/)
    expect(
      screen.getByRole('link', { name: /publicar/i }).getAttribute('href'),
    ).toBe('/admin')
  })
})
