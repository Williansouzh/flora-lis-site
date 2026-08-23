import {fireEvent, screen, waitFor} from '@testing-library/react'
import { renderWithIntl } from '@/lib/i18n/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { adminFetch } from '@/lib/api/admin-fetch'
import type { Campaign } from '@/types/campaign'
import { CampaignsManager } from './campaigns-manager'

vi.mock('@/lib/api/admin-fetch', () => ({ adminFetch: vi.fn() }))
vi.mock('./campaigns/campaign-form', () => ({
  CampaignForm: ({ campaign, onCancel, onSaved }: {
    campaign: Campaign | null; onCancel: () => void; onSaved: (campaign: Campaign) => void
  }) => <div><span>{campaign ? `Editando ${campaign.name}` : 'Criando campanha'}</span>
    <button onClick={onCancel}>Cancelar editor</button>
    {campaign && <button onClick={() => onSaved({ ...campaign, name: 'Atualizada' })}>Salvar mock</button>}
  </div>,
}))

const campaign: Campaign = {
  id: 'c1', name: 'Natal', slug: 'natal', published: true,
  startsAt: '2026-12-01T10:00:00.000Z', endsAt: '2026-12-25T10:00:00.000Z',
  heroTitle: 'Natal', heroSubtitle: '', heroImage: '', ctaLabel: '', ctaHref: '',
  accentColor: '#123456', announcementText: '', showCountdown: false,
  collectionTitle: '', productIds: [], state: 'scheduled', isActiveNow: false,
}

describe('CampaignsManager', () => {
  beforeEach(() => vi.mocked(adminFetch).mockReset())

  it('shows empty state and opens/closes creation', () => {
    renderWithIntl(<CampaignsManager initial={[]} products={[]} />)
    expect(screen.getByText(/Nenhuma campanha/)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /Nova campanha/ }))
    expect(screen.getByText('Criando campanha')).toBeInTheDocument()
    fireEvent.click(screen.getByText('Cancelar editor'))
    expect(screen.getByText(/Nenhuma campanha/)).toBeInTheDocument()
  })

  it('edits and replaces a campaign returned by the form', () => {
    renderWithIntl(<CampaignsManager initial={[campaign]} products={[]} />)
    fireEvent.click(screen.getByRole('button', { name: 'Editar' }))
    fireEvent.click(screen.getByText('Salvar mock'))
    expect(screen.getByText('Atualizada')).toBeInTheDocument()
  })

  it('requires confirmation and removes only after a successful response', async () => {
    const confirm = vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValueOnce(true)
    vi.mocked(adminFetch).mockResolvedValue({ ok: true } as Response)
    renderWithIntl(<CampaignsManager initial={[campaign]} products={[]} />)
    const remove = screen.getByRole('button', { name: 'Remover Natal' })
    fireEvent.click(remove)
    expect(adminFetch).not.toHaveBeenCalled()
    fireEvent.click(remove)
    await waitFor(() => expect(adminFetch).toHaveBeenCalledWith('/api/admin/campaigns/c1', { method: 'DELETE' }))
    expect(screen.getByText(/Nenhuma campanha/)).toBeInTheDocument()
    confirm.mockRestore()
  })
})
