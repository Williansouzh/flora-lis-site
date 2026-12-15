'use client'

import { useState } from 'react'
import { useTranslations } from 'next-intl'
import { LoaderCircle, PackageCheck, Printer, RefreshCw, XCircle } from 'lucide-react'
import useSWR from 'swr'
import { Input } from '@/components/ui/input'
import { adminFetch } from '@/lib/api/admin-fetch'
import { formatCurrency } from '@/lib/utils/format'
import type { Order, OrderShipping } from '@/types/order'
import type { ShippingLabel, ShippingSettingsResponse } from '@/types/shipping'

type Action = 'generate' | 'refresh' | 'cancel'

const fetcher = (url: string) => adminFetch(url).then((response) => (response.ok ? response.json() : null))

/**
 * Etiqueta do Melhor Envio de um pedido com frete nacional: gerar (paga do saldo
 * da conta do lojista, gera e busca o rastreio), atualizar o rastreio, imprimir e
 * cancelar. A API retoma do passo que parou, então "tentar de novo" é seguro.
 */
export function ShippingLabelPanel({ order, onChanged }: { order: Order; onChanged: () => void }) {
  // Wrapper: os hooks (consulta da etiqueta e das configurações) só rodam em pedido com frete do Melhor Envio.
  if (order.shipping?.provider !== 'melhor_envio') return null
  return <ShippingLabelCard order={order} shipping={order.shipping} onChanged={onChanged} />
}

function ShippingLabelCard({ order, shipping, onChanged }: { order: Order; shipping: OrderShipping; onChanged: () => void }) {
  const t = useTranslations('admin.shipping.label')
  const hasLabel = Boolean(shipping?.labelStatus)
  const [busy, setBusy] = useState<Action | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [invoiceKey, setInvoiceKey] = useState('')

  // Só lojas que emitem NF-e precisam informar a chave em cada etiqueta.
  const { data: settings } = useSWR<ShippingSettingsResponse | null>('/api/admin/shipping/settings', fetcher, {
    revalidateOnFocus: false,
  })
  const needsInvoice = settings?.settings.nonCommercial === false

  // A etiqueta só é consultada quando o pedido já tem uma (o espelho no pedido diz isso).
  const { data: label = null, mutate: mutateLabel } = useSWR<ShippingLabel | null>(
    hasLabel ? `/api/orders/${order.id}/shipping-label` : null,
    fetcher,
    { revalidateOnFocus: false },
  )

  async function run(action: Action) {
    if (action === 'cancel' && !window.confirm(t('cancelConfirm'))) return
    setBusy(action)
    setError(null)
    try {
      const url = `/api/orders/${order.id}/shipping-label${action === 'refresh' ? '/refresh' : ''}`
      const response = await adminFetch(url, {
        method: action === 'cancel' ? 'DELETE' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: action === 'generate' ? JSON.stringify(needsInvoice ? { invoiceKey: invoiceKey.replace(/\D/g, '') } : {}) : undefined,
      })
      const body = (await response.json().catch(() => null)) as (ShippingLabel & { error?: string }) | null
      if (!response.ok) {
        setError(body?.error ?? t('failed'))
        // O passo que falhou fica gravado: recarrega para o botão virar "tentar de novo".
        await mutateLabel()
      } else {
        await mutateLabel(action === 'cancel' ? null : body, { revalidate: false })
        onChanged()
      }
    } catch {
      setError(t('failed'))
    }
    setBusy(null)
  }

  const status = label?.status ?? (shipping.labelStatus || 'none')
  const generated = status === 'generated'
  const canGenerate = !generated
  const trackingCode = label?.trackingCode || shipping.trackingCode
  const printUrl = label?.printUrl || shipping.labelUrl

  return (
    <section className="mt-5 rounded-md border border-border bg-card p-3 sm:p-4" aria-labelledby={`label-${order.id}`}>
      <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-start sm:justify-between">
        <div className="min-w-0 break-words">
          <h4 id={`label-${order.id}`} className="flex items-center gap-2 text-sm font-semibold text-foreground">
            <PackageCheck className="size-4" aria-hidden />
            {t('title')}
          </h4>
          <p className="mt-1 text-muted-foreground">
            {t('service')}: {shipping.label} · {formatCurrency(shipping.price)}
          </p>
          <p className="text-muted-foreground">
            {t('status')}: <span className="font-medium text-foreground">{t(`statuses.${status}`)}</span>
            {label?.shipmentStatus ? ` · ${t('shipment', { status: label.shipmentStatus })}` : ''}
          </p>
          {generated && (
            <p className="text-muted-foreground">
              {t('tracking')}: <span className="break-all font-mono font-medium text-foreground">{trackingCode || t('trackingPending')}</span>
              {label && label.priceCents > 0 ? ` · ${t('cost')}: ${formatCurrency(label.priceCents)}` : ''}
            </p>
          )}
        </div>

        <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
          {canGenerate && (
            <button
              type="button"
              onClick={() => void run('generate')}
              disabled={busy !== null || (needsInvoice && invoiceKey.replace(/\D/g, '').length !== 44)}
              className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-md sm:min-h-10 sm:w-auto bg-vinho px-3 py-2 text-sm font-medium outline-none focus-visible:ring-2 focus-visible:ring-vinho/40 sm:text-xs text-primary-foreground disabled:opacity-50"
            >
              {busy === 'generate' && <LoaderCircle className="size-3.5 animate-spin" aria-hidden />}
              {status === 'carted' || status === 'purchased' ? t('retry') : t('generate')}
            </button>
          )}
          {generated && printUrl && (
            <a
              href={printUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-md sm:min-h-10 sm:w-auto border border-border bg-card px-3 py-2 text-sm font-medium outline-none focus-visible:ring-2 focus-visible:ring-vinho/40 sm:text-xs text-foreground transition-colors hover:border-vinho hover:text-vinho"
            >
              <Printer className="size-3.5" aria-hidden /> {t('print')}
            </a>
          )}
          {generated && (
            <button
              type="button"
              onClick={() => void run('refresh')}
              disabled={busy !== null}
              className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-md sm:min-h-10 sm:w-auto border border-border bg-card px-3 py-2 text-sm font-medium outline-none focus-visible:ring-2 focus-visible:ring-vinho/40 sm:text-xs text-foreground hover:border-vinho hover:text-vinho disabled:opacity-50"
            >
              {busy === 'refresh' ? <LoaderCircle className="size-3.5 animate-spin" aria-hidden /> : <RefreshCw className="size-3.5" aria-hidden />}
              {t('refresh')}
            </button>
          )}
          {(generated || status === 'purchased') && (
            <button
              type="button"
              onClick={() => void run('cancel')}
              disabled={busy !== null}
              className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-md sm:min-h-10 sm:w-auto border border-border bg-card px-3 py-2 text-sm font-medium outline-none focus-visible:ring-2 focus-visible:ring-vinho/40 sm:text-xs text-destructive hover:border-destructive disabled:opacity-50"
            >
              {busy === 'cancel' ? <LoaderCircle className="size-3.5 animate-spin" aria-hidden /> : <XCircle className="size-3.5" aria-hidden />}
              {t('cancel')}
            </button>
          )}
        </div>
      </div>

      {canGenerate && needsInvoice && (
        <div className="mt-3 w-full max-w-md">
          <label htmlFor={`invoice-${order.id}`} className="mb-1 block text-sm font-medium text-foreground sm:text-xs">{t('invoiceKey')}</label>
          <Input
            id={`invoice-${order.id}`}
            inputMode="numeric"
            maxLength={54}
            value={invoiceKey}
            onChange={(event) => setInvoiceKey(event.target.value)}
            aria-describedby={`invoice-${order.id}-help`}
          />
          <p id={`invoice-${order.id}-help`} className="mt-1 text-xs text-muted-foreground">{t('invoiceKeyHelper')}</p>
        </div>
      )}

      {busy === 'generate' && <p role="status" className="mt-3 text-sm sm:text-xs text-muted-foreground">{t('generating')}</p>}
      {(error || label?.lastError) && (
        <p role="alert" className="mt-3 break-words rounded-md bg-destructive/10 px-3 py-2 text-sm sm:text-xs text-destructive">{error ?? label?.lastError}</p>
      )}
    </section>
  )
}
