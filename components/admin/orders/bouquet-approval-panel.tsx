'use client'

import { useEffect, useRef, useState } from 'react'
import { useTranslations } from 'next-intl'
import {
  Camera,
  CheckCircle2,
  Clock,
  LoaderCircle,
  MessageCircle,
  PenLine,
  Send,
  ShieldCheck,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { Badge } from '@/components/ui/badge'
import { adminFetch } from '@/lib/api/admin-fetch'
import { formatDateTime } from '@/lib/utils/format'
import type { BouquetPreview, BouquetPreviewState, Order } from '@/types/order'

const PREVIEWABLE = new Set(['confirmado', 'em_preparo'])

/** Estado que vale agora: o prazo vencido conta como vencido sem esperar o cron. */
function effectiveState(preview: BouquetPreview, now: number): BouquetPreviewState {
  return preview.state === 'awaiting' && new Date(preview.expiresAt).getTime() <= now
    ? 'expired'
    : preview.state
}

function clears(preview: BouquetPreview, now: number): boolean {
  const state = effectiveState(preview, now)
  return state === 'approved' || state === 'released' ||
    (state === 'expired' && preview.onTimeout === 'ship')
}

const STATE_VARIANT: Record<BouquetPreviewState, 'alerta' | 'sucesso' | 'perigo' | 'neutral'> = {
  awaiting: 'alerta',
  approved: 'sucesso',
  changes_requested: 'perigo',
  expired: 'neutral',
  released: 'sucesso',
  replaced: 'neutral',
}

/** Relógio de segundos só enquanto existe prazo correndo. */
function useNow(active: boolean): number {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    if (!active) return
    const timer = window.setInterval(() => setNow(Date.now()), 1_000)
    return () => window.clearInterval(timer)
  }, [active])
  return now
}

/** Telefone salvo sem DDI (padrão BR) ganha o 55 para o wa.me. */
function whatsappDigits(phone: string | undefined): string {
  const digits = phone?.replace(/\D/g, '') ?? ''
  if (!digits) return ''
  return digits.length <= 11 ? `55${digits}` : digits
}

/**
 * "Olha como ficou": a florista fotografa o buquê pronto, o cliente aprova ou
 * pede ajuste pela página do pedido, e o despacho só libera depois disso (ou
 * do prazo da loja). O e-mail sai sozinho; o WhatsApp abre com a mensagem
 * pronta, porque o envio automático depende do canal oficial da loja.
 */
export function BouquetApprovalPanel({
  order,
  onChanged,
}: {
  order: Order
  onChanged: () => void
}) {
  const t = useTranslations('admin.orders.bouquet')
  const inputRef = useRef<HTMLInputElement>(null)
  const [photoUrl, setPhotoUrl] = useState('')
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState<null | 'upload' | 'send' | 'release'>(null)
  const [error, setError] = useState<string | null>(null)

  const previews = order.bouquetPreviews ?? []
  const current = previews.at(-1) ?? null
  const awaiting = current?.state === 'awaiting'
  const now = useNow(awaiting)
  const canSend = PREVIEWABLE.has(order.status)

  if (order.origin === 'pdv' || (!canSend && previews.length === 0)) return null

  const state = current ? effectiveState(current, now) : null
  const remainingMs = current ? new Date(current.expiresAt).getTime() - now : 0
  const remaining = `${Math.max(0, Math.floor(remainingMs / 60_000))}:${String(
    Math.max(0, Math.floor((remainingMs % 60_000) / 1_000)),
  ).padStart(2, '0')}`

  const trackingUrl = typeof window !== 'undefined' && order.accessToken
    ? `${window.location.origin}/meu-pedido/${order.id}?token=${encodeURIComponent(order.accessToken)}#aprovacao`
    : ''
  const phone = whatsappDigits(order.customerPhone)
  const whatsappUrl = phone && trackingUrl && awaiting && state === 'awaiting'
    ? `https://wa.me/${phone}?text=${encodeURIComponent(
        t('whatsappMessage', { name: order.customerName.split(' ')[0] ?? '', url: trackingUrl }),
      )}`
    : null

  async function upload(file: File) {
    setBusy('upload'); setError(null)
    try {
      const body = new FormData()
      body.append('file', file)
      const res = await adminFetch('/api/admin/upload', { method: 'POST', body })
      const data = (await res.json().catch(() => ({}))) as { url?: string; error?: string }
      if (!res.ok || !data.url) throw new Error(data.error ?? t('uploadFailed'))
      setPhotoUrl(data.url)
    } catch (err) {
      setError(err instanceof Error ? err.message : t('uploadFailed'))
    } finally {
      setBusy(null)
    }
  }

  async function post(path: string, body?: unknown, kind: 'send' | 'release' = 'send') {
    setBusy(kind); setError(null)
    try {
      const res = await adminFetch(`/api/orders/${order.id}/bouquet-previews${path}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: body === undefined ? undefined : JSON.stringify(body),
      })
      if (!res.ok) {
        const data = (await res.json().catch(() => null)) as { error?: string } | null
        throw new Error(data?.error ?? t('failed'))
      }
      setPhotoUrl(''); setNote('')
      onChanged()
    } catch (err) {
      setError(err instanceof Error ? err.message : t('failed'))
    } finally {
      setBusy(null)
    }
  }

  return (
    <section className="mt-5 rounded-lg border border-border bg-card p-4" aria-labelledby={`bouquet-${order.id}`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 id={`bouquet-${order.id}`} className="flex items-center gap-2 font-medium text-foreground">
          <Camera className="size-4 text-vinho" /> {t('title')}
        </h3>
        {current && state && (
          <Badge variant={STATE_VARIANT[state]}>
            {state === 'awaiting' ? t('remaining', { time: remaining }) : t(`state.${state}`)}
          </Badge>
        )}
      </div>

      {current && state && (
        <div className="mt-3 flex gap-3">
          {current.photoUrl && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={current.photoUrl} alt={t('photoAlt')}
              className="size-24 shrink-0 rounded-md border border-border object-cover" />
          )}
          <div className="min-w-0 space-y-1 text-xs text-texto-suave">
            <p>{t('sentAt', { date: formatDateTime(current.sentAt) })}</p>
            {current.storeNote && <p className="italic">“{current.storeNote}”</p>}
            {current.customerComment && (
              <p className="rounded-md bg-creme/60 px-2 py-1.5 text-foreground">
                <PenLine className="mr-1 inline size-3.5" />
                <strong>{t('customerSaid')}</strong> {current.customerComment}
              </p>
            )}
            <p className="font-medium text-foreground">
              {clears(current, now) ? (
                <><CheckCircle2 className="mr-1 inline size-3.5 text-musgo" />{t('cleared')}</>
              ) : state === 'awaiting' ? (
                <><Clock className="mr-1 inline size-3.5" />{t(current.onTimeout === 'ship' ? 'waitingShip' : 'waitingHold')}</>
              ) : state === 'changes_requested' ? t('needsNewPhoto') : t('needsRelease')}
            </p>
          </div>
        </div>
      )}

      {canSend && !(current && clears(current, now)) && (
        <div className="mt-4 space-y-3 border-t border-border pt-4">
          <p className="text-xs text-texto-suave">
            {current ? t('sendAnotherHint') : t('sendHint')}
          </p>
          <div className="flex flex-wrap items-center gap-3">
            <input ref={inputRef} type="file" accept="image/jpeg,image/png,image/webp,image/avif" capture="environment"
              className="hidden"
              onChange={(event) => {
                const file = event.target.files?.[0]
                if (file) void upload(file)
                event.target.value = ''
              }} />
            {photoUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={photoUrl} alt={t('photoAlt')} className="size-20 rounded-md border border-border object-cover" />
            ) : null}
            <Button type="button" variant="outline" disabled={busy !== null} onClick={() => inputRef.current?.click()}>
              {busy === 'upload' ? <LoaderCircle className="size-4 animate-spin" /> : <Camera className="size-4" />}
              {photoUrl ? t('changePhoto') : t('takePhoto')}
            </Button>
          </div>
          <Textarea value={note} maxLength={500} rows={2} placeholder={t('notePlaceholder')}
            onChange={(event) => setNote(event.target.value)} aria-label={t('noteLabel')} />
          <div className="flex flex-wrap gap-2">
            <Button type="button" disabled={!photoUrl || busy !== null}
              onClick={() => void post('', { photoUrl, note: note.trim() || undefined })}>
              {busy === 'send' ? <LoaderCircle className="size-4 animate-spin" /> : <Send className="size-4" />}
              {t('send')}
            </Button>
            <Button type="button" variant="ghost" disabled={busy !== null}
              onClick={() => {
                if (window.confirm(t('releaseConfirm'))) void post('/release', undefined, 'release')
              }}>
              {busy === 'release' ? <LoaderCircle className="size-4 animate-spin" /> : <ShieldCheck className="size-4" />}
              {t('release')}
            </Button>
          </div>
        </div>
      )}

      {whatsappUrl && (
        <a href={whatsappUrl} target="_blank" rel="noopener noreferrer"
          className="mt-3 inline-flex min-h-10 items-center gap-2 rounded-md border border-border px-3 text-xs font-medium text-foreground hover:border-vinho hover:text-vinho">
          <MessageCircle className="size-4 text-green-600" /> {t('whatsapp')}
        </a>
      )}

      {previews.length > 1 && (
        <details className="mt-3 text-xs text-texto-suave">
          <summary className="cursor-pointer">{t('history', { count: previews.length - 1 })}</summary>
          <ul className="mt-2 space-y-1">
            {previews.slice(0, -1).reverse().map((preview) => (
              <li key={preview.id ?? preview._id ?? preview.sentAt}>
                {formatDateTime(preview.sentAt)} · {t(`state.${preview.state}`)}
                {preview.customerComment ? ` — “${preview.customerComment}”` : ''}
              </li>
            ))}
          </ul>
        </details>
      )}

      {error && <p role="alert" className="mt-2 text-sm text-destructive">{error}</p>}
    </section>
  )
}
