import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, render, screen } from '@testing-library/react'
import { NextIntlClientProvider } from 'next-intl'
import orders from '@/messages/pt-BR/admin/orders.json'
import type { Order } from '@/types/order'

const refresh = vi.hoisted(() => vi.fn())
const router = vi.hoisted(() => ({ refresh }))
vi.mock('next/navigation', () => ({ useRouter: () => router }))

import { ReceiptFiscal } from './receipt-fiscal'

const view = (fiscal: Partial<NonNullable<Order['fiscal']>>) => (
  <NextIntlClientProvider locale="pt-BR" messages={{ admin: { orders } }}>
    <ReceiptFiscal fiscal={{ docType: 'nfce', status: 'pendente', ...fiscal }} />
  </NextIntlClientProvider>
)

beforeEach(() => vi.useFakeTimers())
afterEach(() => {
  cleanup()
  vi.useRealTimers()
  refresh.mockReset()
})

describe('ReceiptFiscal', () => {
  it('se atualiza enquanto a nota está na fila e oferece o cupom quando ela sai', () => {
    const { rerender } = render(view({}))
    expect(screen.getByRole('status').textContent).toContain('Emitindo a NFC-e')
    act(() => vi.advanceTimersByTime(3000))
    expect(refresh).toHaveBeenCalledTimes(1)

    rerender(view({ status: 'autorizada', danfeUrl: 'https://app.test/n.pdf' }))
    expect(screen.getByRole('link', { name: /Imprimir NFC-e/ }).getAttribute('href')).toBe('https://app.test/n.pdf')
    act(() => vi.advanceTimersByTime(30_000))
    expect(refresh).toHaveBeenCalledTimes(1)
  })

  it('desiste de esperar depois de um minuto e diz o que fazer', () => {
    render(view({}))
    for (let i = 0; i < 25; i++) act(() => vi.advanceTimersByTime(3000))
    expect(refresh).toHaveBeenCalledTimes(20)
    expect(screen.getByRole('status').textContent).toContain('continua na fila')
  })

  it('mostra o motivo da recusa', () => {
    render(view({ status: 'rejeitada', lastError: 'NCM inexistente' }))
    expect(screen.getByRole('status').textContent).toContain('NCM inexistente')
  })
})
