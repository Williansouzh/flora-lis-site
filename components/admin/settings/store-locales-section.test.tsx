import { fireEvent, screen, waitFor } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { renderWithIntl } from '@/lib/i18n/test-utils'
import type { StoreLocales } from '@/types/i18n'
import { StoreLocalesSection } from './store-locales-section'

const refresh = vi.fn()
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh }) }))

const adminFetch = vi.fn()
vi.mock('@/lib/api/admin-fetch', () => ({
  adminFetch: (...args: unknown[]) => adminFetch(...args),
}))

const MONOLINGUE: StoreLocales = { default: 'pt-BR', supported: ['pt-BR'] }

describe('StoreLocalesSection', () => {
  /*
   * O idioma padrão é o que a URL SEM prefixo responde. Se pudesse ser
   * desmarcado, a loja declararia não oferecer o idioma da própria home — e o
   * seletor sumiria justamente do idioma em que o visitante chegou.
   */
  it('não oferece o idioma padrão como caixa desmarcável', () => {
    renderWithIntl(<StoreLocalesSection current={MONOLINGUE} />)

    expect(screen.getByRole('checkbox', { name: /Inglês/ })).toBeInTheDocument()
    expect(
      screen.getByRole('checkbox', { name: /Espanhol/ }),
    ).toBeInTheDocument()
    expect(screen.queryByRole('checkbox', { name: /Português/ })).toBeNull()
  })

  /* Loja de um idioma só é o estado de toda loja hoje — precisa ficar claro. */
  it('avisa que o seletor fica oculto com um idioma só', () => {
    renderWithIntl(<StoreLocalesSection current={MONOLINGUE} />)
    expect(
      screen.getByText(/seletor de idioma fica oculto/),
    ).toBeInTheDocument()
  })

  it('envia a lista ao marcar um idioma', async () => {
    adminFetch.mockResolvedValueOnce({ ok: true })
    renderWithIntl(<StoreLocalesSection current={MONOLINGUE} />)

    fireEvent.click(screen.getByRole('checkbox', { name: /Inglês/ }))

    await waitFor(() => {
      expect(adminFetch).toHaveBeenCalledWith(
        '/api/admin/store-locales',
        expect.objectContaining({
          method: 'PATCH',
          body: JSON.stringify({ locales: ['pt-BR', 'en-US'] }),
        }),
      )
    })
    await waitFor(() => expect(refresh).toHaveBeenCalled())
  })

  it('desmarcar remove só aquele idioma', async () => {
    adminFetch.mockResolvedValueOnce({ ok: true })
    renderWithIntl(
      <StoreLocalesSection
        current={{ default: 'pt-BR', supported: ['pt-BR', 'en-US', 'es-419'] }}
      />,
    )

    fireEvent.click(screen.getByRole('checkbox', { name: /Inglês/ }))

    await waitFor(() => {
      expect(adminFetch).toHaveBeenCalledWith(
        '/api/admin/store-locales',
        expect.objectContaining({
          body: JSON.stringify({ locales: ['pt-BR', 'es-419'] }),
        }),
      )
    })
  })

  /*
   * Publicar um idioma sem tradução mostra a chave crua ao CLIENTE. O aviso é
   * o único ponto em que o lojista pode aprender isso antes de divulgar a loja.
   */
  it('avisa sobre texto sem tradução quando há mais de um idioma', () => {
    renderWithIntl(
      <StoreLocalesSection
        current={{ default: 'pt-BR', supported: ['pt-BR', 'en-US'] }}
      />,
    )
    expect(screen.getByText(/chave crua/)).toBeInTheDocument()
  })

  it('reverte a marcação quando o salvamento falha', async () => {
    adminFetch.mockResolvedValueOnce({ ok: false })
    renderWithIntl(<StoreLocalesSection current={MONOLINGUE} />)

    const english = screen.getByRole('checkbox', {
      name: /Inglês/,
    }) as HTMLInputElement
    fireEvent.click(english)

    await waitFor(() => expect(screen.getByRole('alert')).toBeInTheDocument())
    expect(english.checked).toBe(false)
  })
})
