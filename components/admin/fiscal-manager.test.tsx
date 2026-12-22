import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { NextIntlClientProvider } from 'next-intl'
import fiscal from '@/messages/pt-BR/admin/fiscal.json'

const adminFetch = vi.hoisted(() => vi.fn())
vi.mock('@/lib/api/admin-fetch', () => ({ adminFetch }))

import { FiscalManager } from './fiscal-manager'

function setup() {
  adminFetch.mockResolvedValue(new Response(JSON.stringify({ profile: null, allowed: true, readiness: [] })))
  render(
    <NextIntlClientProvider locale="pt-BR" messages={{ admin: { fiscal } }} onError={() => undefined}>
      <FiscalManager initial={{ profile: null, allowed: true, readiness: [] }} />
    </NextIntlClientProvider>,
  )
  return screen.getByLabelText(fiscal.credentials.certificate)
}

const sentCertificate = () => JSON.parse(adminFetch.mock.calls[0][1].body).certificateA1

afterEach(() => {
  cleanup()
  adminFetch.mockReset()
})

describe('FiscalManager: certificado A1', () => {
  it('envia o arquivo escolhido em base64', async () => {
    const input = setup()
    fireEvent.change(input, { target: { files: [new File([new Uint8Array([0, 255, 16])], 'loja.pfx')] } })
    await waitFor(async () => {
      adminFetch.mockClear()
      fireEvent.click(screen.getAllByRole('button').at(-1)!)
      expect(sentCertificate()).toBe('AP8Q')
    })
  })

  it('recusa arquivo que não é certificado e não o envia', async () => {
    const input = setup()
    fireEvent.change(input, { target: { files: [new File(['x'], 'foto.png')] } })
    expect(await screen.findByText(fiscal.credentials.certificateInvalid)).toBeTruthy()
    fireEvent.click(screen.getAllByRole('button').at(-1)!)
    expect(sentCertificate()).toBe('')
  })
})
