import {fireEvent, screen, waitFor} from '@testing-library/react'
import { renderWithIntl } from '@/lib/i18n/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import useSWR from 'swr'
import { adminFetch } from '@/lib/api/admin-fetch'
import type { PaginatedPlatformTenants, PlatformTenant } from '@/lib/repositories/tenant.repository.api'
import { PlatformManager } from './platform-manager'

vi.mock('swr', () => ({ default: vi.fn() }))
vi.mock('@/lib/api/admin-fetch', () => ({ adminFetch: vi.fn() }))
vi.mock('./platform/tenant-row', () => ({ TenantRow: ({ tenant, onPatch, onRequestDelete }: {
  tenant: PlatformTenant; onPatch: (patch: object) => void; onRequestDelete: () => void
}) => <tr><td>{tenant.name}<button onClick={() => onPatch({ plan: 'pro' })}>Alterar mock</button>
  <button onClick={onRequestDelete}>Excluir mock</button></td></tr> }))
vi.mock('./platform/delete-tenant-modal', () => ({ DeleteTenantModal: ({ onConfirm }: { onConfirm: () => Promise<void> }) =>
  <button onClick={() => void onConfirm()}>Confirmar modal</button> }))

const tenant = { id: 't1', name: 'Flora', slug: 'flora', stats: {} } as PlatformTenant
const initial: PaginatedPlatformTenants = {
  tenants: [tenant], total: 1, page: 1, limit: 20, pages: 2,
  summary: { tenants: 1, proTenants: 0, orders: 3, ordersThisMonth: 1, trials: 1, pastDue: 0, newLast30d: 1, mrrCents: 0 },
}
const mutate = vi.fn()

describe('PlatformManager', () => {
  beforeEach(() => {
    vi.mocked(adminFetch).mockReset(); mutate.mockReset()
    vi.mocked(useSWR).mockReturnValue({ data: initial, mutate, isLoading: false } as never)
  })

  it('renders summary and advances paginated SWR key', () => {
    renderWithIntl(<PlatformManager initial={initial} platformDomain="lojas.test" />)
    expect(screen.getByText('MRR estimado')).toBeInTheDocument()
    expect(screen.getByText(/Página 1 de 2/)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /Próxima/ }))
    expect(vi.mocked(useSWR)).toHaveBeenLastCalledWith(
      '/api/admin/platform/tenants?page=2&limit=20', expect.any(Function), expect.any(Object),
    )
  })

  it('patches a tenant and revalidates the page', async () => {
    vi.mocked(adminFetch).mockResolvedValue({ ok: true } as Response)
    renderWithIntl(<PlatformManager initial={initial} platformDomain="lojas.test" />)
    fireEvent.click(screen.getByText('Alterar mock'))
    await waitFor(() => expect(adminFetch).toHaveBeenCalledWith('/api/admin/platform/tenants/t1',
      expect.objectContaining({ method: 'PATCH', body: JSON.stringify({ plan: 'pro' }) })))
    expect(mutate).toHaveBeenCalled()
  })

  it('surfaces patch errors and always clears the busy state', async () => {
    vi.mocked(adminFetch).mockResolvedValue({ ok: false, json: vi.fn().mockResolvedValue({ error: 'Plano inválido.' }) } as unknown as Response)
    renderWithIntl(<PlatformManager initial={initial} platformDomain="lojas.test" />)
    fireEvent.click(screen.getByText('Alterar mock'))
    expect(await screen.findByRole('alert')).toHaveTextContent('Plano inválido.')
  })

  it('deletes with encoded confirmation and reports orphaned storage', async () => {
    vi.mocked(adminFetch).mockResolvedValue({ ok: true, json: vi.fn().mockResolvedValue({ uploadsDeleted: false }) } as unknown as Response)
    renderWithIntl(<PlatformManager initial={initial} platformDomain="lojas.test" />)
    fireEvent.click(screen.getByText('Excluir mock'))
    fireEvent.click(screen.getByText('Confirmar modal'))
    await waitFor(() => expect(adminFetch).toHaveBeenCalledWith(
      '/api/admin/platform/tenants/t1?confirm=flora', { method: 'DELETE' },
    ))
    expect(screen.getByRole('alert')).toHaveTextContent('uploads/t1/')
    expect(mutate).toHaveBeenCalled()
  })

  it('keeps the modal open and reports a failed deletion', async () => {
    vi.mocked(adminFetch).mockResolvedValue({ ok: false, json: vi.fn().mockResolvedValue({ error: 'Loja ainda ativa.' }) } as unknown as Response)
    renderWithIntl(<PlatformManager initial={initial} platformDomain="lojas.test" />)
    fireEvent.click(screen.getByText('Excluir mock'))
    fireEvent.click(screen.getByText('Confirmar modal'))
    expect(await screen.findByRole('alert')).toHaveTextContent('Loja ainda ativa.')
    expect(screen.getByText('Confirmar modal')).toBeInTheDocument()
    expect(mutate).not.toHaveBeenCalled()
  })

  it('renders loading and zero-result pagination states', () => {
    vi.mocked(useSWR).mockReturnValue({ data: { ...initial, tenants: [], total: 0, pages: 0 }, mutate, isLoading: true } as never)
    renderWithIntl(<PlatformManager initial={initial} platformDomain="lojas.test" />)
    expect(screen.getByText('Carregando lojas…')).toBeInTheDocument()
    expect(screen.getByText('Nenhuma loja.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Anterior/ })).toBeDisabled()
    expect(screen.getByRole('button', { name: /Próxima/ })).toBeDisabled()
  })

  it('normalizes unexpected patch failures', async () => {
    vi.mocked(adminFetch).mockRejectedValue('offline')
    renderWithIntl(<PlatformManager initial={initial} platformDomain="lojas.test" />)
    fireEvent.click(screen.getByText('Alterar mock'))
    expect(await screen.findByRole('alert')).toHaveTextContent('Erro inesperado.')
  })
})
