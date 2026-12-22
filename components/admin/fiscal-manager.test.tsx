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

describe('FiscalManager: numeração', () => {
  const sent = () => JSON.parse(adminFetch.mock.calls[0][1].body)

  it('em branco manda 0 (automática) e só aceita números', () => {
    setup()
    const next = screen.getByLabelText(fiscal.numbering.nfceNext) as HTMLInputElement
    expect(next.value).toBe('')
    fireEvent.change(next, { target: { value: '1.501' } })
    fireEvent.change(screen.getByLabelText(fiscal.numbering.nfceSeries), { target: { value: '2' } })
    fireEvent.click(screen.getAllByRole('button').at(-1)!)
    expect(sent()).toMatchObject({ nfceSeries: 2, nfceNextNumber: 1501, nfeSeries: 1, nfeNextNumber: 0 })
  })
})

describe('FiscalManager: CNPJ e CEP', () => {
  it('vão só com números, mesmo digitados com pontuação', () => {
    setup()
    fireEvent.change(screen.getByLabelText(fiscal.data.taxId), { target: { value: '12.345.678/0001-99' } })
    fireEvent.change(screen.getByLabelText(fiscal.address.zipCode), { target: { value: '01310-100' } })
    fireEvent.click(screen.getAllByRole('button').at(-1)!)
    const call = adminFetch.mock.calls.find(([url]) => url === '/api/admin/fiscal')!
    expect(JSON.parse(call[1].body)).toMatchObject({ cnpj: '12345678000199', zipCode: '01310100' })
  })
})
