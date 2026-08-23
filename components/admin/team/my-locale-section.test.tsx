import { fireEvent, screen, waitFor } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { renderWithIntl } from '@/lib/i18n/test-utils'
import { MyLocaleSection } from './my-locale-section'

const refresh = vi.fn()
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh }) }))

const adminFetch = vi.fn()
vi.mock('@/lib/api/admin-fetch', () => ({
  adminFetch: (...args: unknown[]) => adminFetch(...args),
}))

describe('MyLocaleSection', () => {
  it('mostra a preferência atual e a opção automática', () => {
    renderWithIntl(<MyLocaleSection current="en-US" />)

    const select = screen.getByRole('combobox') as HTMLSelectElement
    expect(select.value).toBe('en-US')
    expect(
      screen.getByRole('option', { name: /Automático/ }),
    ).toBeInTheDocument()
  })

  it('sem preferência, começa em automático', () => {
    renderWithIntl(<MyLocaleSection current={null} />)
    expect((screen.getByRole('combobox') as HTMLSelectElement).value).toBe('')
  })

  /*
   * `router.refresh()` importa: o texto é resolvido no SERVIDOR, então sem ele
   * a tela só trocaria de idioma na próxima navegação — e pareceria que salvar
   * não funcionou.
   */
  it('salva e recarrega o conteúdo do servidor', async () => {
    adminFetch.mockResolvedValueOnce({ ok: true })
    renderWithIntl(<MyLocaleSection current={null} />)

    fireEvent.change(screen.getByRole('combobox'), {
      target: { value: 'es-419' },
    })

    await waitFor(() => {
      expect(adminFetch).toHaveBeenCalledWith(
        '/api/admin/me/locale',
        expect.objectContaining({
          method: 'PATCH',
          body: JSON.stringify({ locale: 'es-419' }),
        }),
      )
    })
    await waitFor(() => expect(refresh).toHaveBeenCalled())
  })

  it('manda null ao voltar para automático', async () => {
    adminFetch.mockResolvedValueOnce({ ok: true })
    renderWithIntl(<MyLocaleSection current="en-US" />)

    fireEvent.change(screen.getByRole('combobox'), { target: { value: '' } })

    await waitFor(() => {
      expect(adminFetch).toHaveBeenCalledWith(
        '/api/admin/me/locale',
        expect.objectContaining({ body: JSON.stringify({ locale: null }) }),
      )
    })
  })

  it('reverte a seleção quando o salvamento falha', async () => {
    adminFetch.mockResolvedValueOnce({ ok: false })
    renderWithIntl(<MyLocaleSection current="en-US" />)

    fireEvent.change(screen.getByRole('combobox'), {
      target: { value: 'es-419' },
    })

    await waitFor(() =>
      expect(screen.getByRole('alert')).toHaveTextContent(
        'Não foi possível alterar o idioma.',
      ),
    )
    expect((screen.getByRole('combobox') as HTMLSelectElement).value).toBe(
      'en-US',
    )
  })
})
