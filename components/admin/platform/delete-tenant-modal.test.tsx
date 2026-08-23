import {fireEvent, screen, waitFor} from '@testing-library/react'
import { renderWithIntl } from '@/lib/i18n/test-utils'
import { describe, expect, it, vi } from 'vitest'
import type { PlatformTenant } from '@/lib/repositories/tenant.repository.api'
import { DeleteTenantModal } from './delete-tenant-modal'

const tenant = { id: 't1', name: 'Flora', slug: 'flora' } as PlatformTenant

describe('DeleteTenantModal', () => {
  it('requires the exact trimmed slug and tracks asynchronous confirmation', async () => {
    let release!: () => void
    const onConfirm = vi.fn(() => new Promise<void>((resolve) => { release = resolve }))
    renderWithIntl(<DeleteTenantModal tenant={tenant} onClose={vi.fn()} onConfirm={onConfirm} />)
    const button = screen.getByRole('button', { name: 'Excluir definitivamente' })
    expect(button).toBeDisabled()
    fireEvent.change(screen.getByLabelText(/Digite/), { target: { value: ' flora ' } })
    expect(button).toBeEnabled()
    fireEvent.click(button)
    expect(button).toBeDisabled()
    release()
    await waitFor(() => expect(button).toBeEnabled())
    expect(onConfirm).toHaveBeenCalledOnce()
  })

  it('delegates cancellation', () => {
    const onClose = vi.fn()
    renderWithIntl(<DeleteTenantModal tenant={tenant} onClose={onClose} onConfirm={vi.fn()} />)
    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }))
    expect(onClose).toHaveBeenCalled()
  })
})
