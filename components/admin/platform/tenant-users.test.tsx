import {fireEvent, screen, waitFor} from '@testing-library/react'
import { renderWithIntl } from '@/lib/i18n/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import useSWR from 'swr'
import { adminFetch } from '@/lib/api/admin-fetch'
import { TenantUsers } from './tenant-users'

vi.mock('swr', () => ({ default: vi.fn() }))
vi.mock('@/lib/api/admin-fetch', () => ({ adminFetch: vi.fn() }))
const swrMock = vi.mocked(useSWR)
const fetchMock = vi.mocked(adminFetch)
const user = { id: 'u1', name: 'Ana', email: 'ana@loja.test', role: 'master' as const, createdAt: '' }

describe('TenantUsers', () => {
  beforeEach(() => { swrMock.mockReset(); fetchMock.mockReset() })

  it('renders loading and empty states', () => {
    swrMock.mockReturnValue({ data: undefined, isLoading: true } as never)
    const { rerender } = renderWithIntl(<TenantUsers tenantId="t1" />)
    expect(screen.getByText('Carregando…')).toBeInTheDocument()
    swrMock.mockReturnValue({ data: { users: [] }, isLoading: false } as never)
    rerender(<TenantUsers tenantId="t2" />)
    expect(screen.getByText('Nenhum usuário.')).toBeInTheDocument()
  })

  it('validates password length before calling the API', async () => {
    swrMock.mockReturnValue({ data: { users: [user] }, isLoading: false } as never)
    renderWithIntl(<TenantUsers tenantId="t1" />)
    fireEvent.click(screen.getByRole('button', { name: /Redefinir senha/ }))
    fireEvent.change(screen.getByLabelText('Nova senha de Ana'), { target: { value: 'curta' } })
    fireEvent.click(screen.getByRole('button', { name: 'Salvar' }))
    expect(await screen.findByText(/mínimo 8/)).toBeInTheDocument()
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('resets a password and clears the editor', async () => {
    swrMock.mockReturnValue({ data: { users: [user] }, isLoading: false } as never)
    fetchMock.mockResolvedValue({ ok: true } as Response)
    renderWithIntl(<TenantUsers tenantId="t1" />)
    fireEvent.click(screen.getByRole('button', { name: /Redefinir senha/ }))
    fireEvent.change(screen.getByLabelText('Nova senha de Ana'), { target: { value: 'segura123' } })
    fireEvent.click(screen.getByRole('button', { name: 'Salvar' }))
    await waitFor(() => expect(fetchMock).toHaveBeenCalledWith(
      '/api/admin/platform/tenants/t1/users/u1/password', expect.objectContaining({ method: 'PATCH' }),
    ))
    expect(screen.getByText(/Senha de ana@loja.test redefinida/)).toBeInTheDocument()
    expect(screen.queryByLabelText('Nova senha de Ana')).not.toBeInTheDocument()
  })

  it('shows the server reset error and supports cancel', async () => {
    swrMock.mockReturnValue({ data: { users: [user] }, isLoading: false } as never)
    fetchMock.mockResolvedValue({ ok: false, json: vi.fn().mockResolvedValue({ error: 'Senha já utilizada.' }) } as unknown as Response)
    renderWithIntl(<TenantUsers tenantId="t1" />)
    fireEvent.click(screen.getByRole('button', { name: /Redefinir senha/ }))
    fireEvent.change(screen.getByLabelText('Nova senha de Ana'), { target: { value: 'segura123' } })
    fireEvent.click(screen.getByRole('button', { name: 'Salvar' }))
    expect(await screen.findByText('Senha já utilizada.')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }))
    expect(screen.queryByLabelText('Nova senha de Ana')).not.toBeInTheDocument()
  })
})
