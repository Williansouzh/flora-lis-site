import {fireEvent, screen, waitFor} from '@testing-library/react'
import { renderWithIntl } from '@/lib/i18n/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { adminFetch } from '@/lib/api/admin-fetch'
import type { PlatformTenant } from '@/lib/repositories/tenant.repository.api'
import { TenantRow } from './tenant-row'

vi.mock('@/lib/api/admin-fetch', () => ({ adminFetch: vi.fn() }))
vi.mock('./tenant-users', () => ({ TenantUsers: ({ tenantId }: { tenantId: string }) => <div>Usuários {tenantId}</div> }))

const tenant: PlatformTenant = {
  id: 't1', name: 'Flora', slug: 'flora', customDomain: null, status: 'active', plan: 'free',
  planActivatedAt: null, onboardingCompleted: true, createdAt: '2026-08-01T00:00:00.000Z',
  stats: { products: 2, orders: 3, admins: 1, ordersThisMonth: 1 },
}

function renderRow(value = tenant, props: Partial<Parameters<typeof TenantRow>[0]> = {}) {
  const defaults = { tenant: value, platformDomain: 'lojas.test', expanded: true, busy: false,
    onToggle: vi.fn(), onPatch: vi.fn(), onRequestDelete: vi.fn(), ...props }
  renderWithIntl(<table><tbody><TenantRow {...defaults} /></tbody></table>)
  return defaults
}

describe('TenantRow', () => {
  beforeEach(() => vi.mocked(adminFetch).mockReset())

  it('renders the platform URL, counts and expanded users', () => {
    renderRow()
    expect(screen.getByRole('link', { name: 'flora.lojas.test' })).toHaveAttribute('href', 'https://flora.lojas.test')
    expect(screen.getByText('Usuários t1')).toBeInTheDocument()
    expect(screen.getByText(/onboarding concluído/)).toBeInTheDocument()
  })

  it('uses the localhost tenant host in the local platform panel', () => {
    renderRow(tenant, { requestHost: 'localhost:3000' })
    expect(
      screen.getByRole('link', { name: 'flora.localhost:3000' }),
    ).toHaveAttribute('href', 'http://flora.localhost:3000')
  })

  it('changes plan and respects suspension confirmation', () => {
    const props = renderRow()
    fireEvent.change(screen.getByRole('combobox'), { target: { value: 'pro' } })
    expect(props.onPatch).toHaveBeenCalledWith({ plan: 'pro' })
    const confirm = vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValueOnce(true)
    fireEvent.click(screen.getByRole('button', { name: /Suspender loja/ }))
    expect(props.onPatch).toHaveBeenCalledTimes(1)
    fireEvent.click(screen.getByRole('button', { name: /Suspender loja/ }))
    expect(props.onPatch).toHaveBeenCalledWith({ status: 'suspended' })
    confirm.mockRestore()
  })

  it('reactivates or requests permanent deletion for suspended tenants', () => {
    const props = renderRow({ ...tenant, status: 'suspended' })
    fireEvent.click(screen.getByRole('button', { name: /Reativar loja/ }))
    expect(props.onPatch).toHaveBeenCalledWith({ status: 'active' })
    fireEvent.click(screen.getByRole('button', { name: /Excluir definitivamente/ }))
    expect(props.onRequestDelete).toHaveBeenCalled()
  })

  it('opens a valid impersonation grant without leaking it into a query string', async () => {
    const open = vi.spyOn(window, 'open').mockImplementation(() => null)
    vi.mocked(adminFetch).mockResolvedValue({ ok: true, json: vi.fn().mockResolvedValue({ code: 'a+b', storeUrl: 'https://flora.test' }) } as unknown as Response)
    renderRow()
    fireEvent.click(screen.getByRole('button', { name: /Entrar como loja/ }))
    await waitFor(() => expect(open).toHaveBeenCalledWith('https://flora.test/admin/entrar#g=a%2Bb', '_blank', 'noopener'))
    open.mockRestore()
  })

  it('keeps collapsed rows inert and exposes busy state', () => {
    const props = renderRow({ ...tenant, customDomain: 'flores.test' }, { expanded: false, busy: true })
    expect(screen.queryByText('Usuários t1')).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'flores.test' })).toHaveAttribute('href', 'https://flores.test')
    expect(screen.getByLabelText('Atualizando loja')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Expandir detalhes' }))
    expect(props.onToggle).toHaveBeenCalled()
  })
})
