'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { LoaderCircle, Printer } from 'lucide-react'
import { useTranslations } from 'next-intl'
import type { Order } from '@/types/order'

const POLL_MS = 3000
/** Um minuto: depois disso a SEFAZ está lenta e o cliente não deve ficar esperando no balcão. */
const MAX_POLLS = 20

/**
 * Nota fiscal na tela do recibo. A emissão é assíncrona: o recibo abre logo após a venda, com a nota ainda na fila, então
 * a página se atualiza até a SEFAZ responder e aí oferece a impressão do cupom (PDF com QR Code, do provedor).
 */
export function ReceiptFiscal({ orderId, fiscal }: { orderId: string; fiscal: NonNullable<Order['fiscal']> }) {
  const t = useTranslations('admin.orders.receipt')
  const router = useRouter()
  const [polls, setPolls] = useState(0)
  const waiting = fiscal.status === 'pendente' && polls < MAX_POLLS

  useEffect(() => {
    if (!waiting) return
    const timer = window.setTimeout(() => {
      setPolls((count) => count + 1)
      router.refresh()
    }, POLL_MS)
    return () => window.clearTimeout(timer)
  }, [waiting, polls, router])

  const doc = fiscal.docType === 'nfe' ? 'NF-e' : 'NFC-e'
  if (fiscal.status === 'autorizada') {
    return (
      <a
        href={`/api/admin/fiscal/orders/${orderId}/danfe`}
        target="_blank"
        rel="noopener noreferrer"
        className="mb-6 flex min-h-11 items-center justify-center gap-2 rounded-lg bg-vinho px-4 text-sm font-semibold text-creme hover:bg-vinho/90 print:hidden"
      >
        <Printer className="size-4" /> {t('printFiscal', { doc })}
      </a>
    )
  }
  if (fiscal.status !== 'pendente' && fiscal.status !== 'rejeitada') return null
  return (
    <p role="status" className="mb-6 flex items-center gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900 print:hidden">
      {waiting && <LoaderCircle className="size-4 shrink-0 animate-spin" />}
      <span>
        {fiscal.status === 'rejeitada'
          ? t('fiscalRejected', { doc, reason: fiscal.lastError ?? '' })
          : waiting
            ? t('fiscalWaiting', { doc })
            : t('fiscalSlow', { doc })}
      </span>
    </p>
  )
}
