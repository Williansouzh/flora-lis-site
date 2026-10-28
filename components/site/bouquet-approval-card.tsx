'use client'

import { useEffect, useState } from 'react'
import { Check, Clock, LoaderCircle, PenLine, Quote, Sparkles } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { interpolate } from '@/lib/i18n/interpolate'
import type { Labels } from '@/lib/i18n/server-labels'
import type { TrackerKey } from '@/lib/i18n/tracker-labels'
import type { BouquetPreview, Order } from '@/types/order'

/** Relógio de segundos enquanto o prazo corre; para sozinho no fim. */
function useCountdown(expiresAt: string, active: boolean): number {
  const target = new Date(expiresAt).getTime()
  const [left, setLeft] = useState(() => target - Date.now())
  useEffect(() => {
    if (!active) return
    const tick = () => setLeft(target - Date.now())
    tick()
    const timer = window.setInterval(tick, 1_000)
    return () => window.clearInterval(timer)
  }, [target, active])
  return left
}

function clock(ms: number): string {
  const seconds = Math.max(0, Math.floor(ms / 1_000))
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`
}

/**
 * A foto do buquê pronto, com o prazo correndo e as duas respostas possíveis.
 * Pedir ajuste exige escrever o que mudar: é o que a florista lê na bancada.
 */
export function BouquetApprovalCard({
  order,
  preview,
  labels,
  onDecided,
}: {
  order: Order
  preview: BouquetPreview
  labels: Labels<TrackerKey>
  onDecided: (order: Order) => void
}) {
  const [mode, setMode] = useState<'idle' | 'changes'>('idle')
  const [comment, setComment] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const open = preview.state === 'awaiting'
  const left = useCountdown(preview.expiresAt, open)
  const total = new Date(preview.expiresAt).getTime() - new Date(preview.sentAt).getTime()
  const state = open && left <= 0 ? 'expired' : preview.state
  const progress = total > 0 ? Math.min(1, Math.max(0, left / total)) : 0

  async function decide(approve: boolean) {
    setBusy(true); setError(null)
    try {
      const res = await fetch(`/api/orders/${encodeURIComponent(order.id)}/bouquet-previews/decision`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          token: order.accessToken ?? '',
          approve,
          comment: comment.trim() || undefined,
        }),
      })
      const body = (await res.json().catch(() => null)) as { order?: Order; error?: string } | null
      if (!res.ok || !body?.order) throw new Error(body?.error ?? labels.decisionError)
      onDecided(body.order)
    } catch (err) {
      setError(err instanceof Error ? err.message : labels.decisionError)
    } finally {
      setBusy(false)
    }
  }

  return (
    <section
      id="aprovacao"
      aria-labelledby="aprovacao-titulo"
      className="scroll-mt-24 overflow-hidden rounded-2xl border border-dourado/40 bg-background shadow-[0_18px_50px_-30px_color-mix(in_srgb,var(--vinho)_55%,transparent)]"
    >
      <div className="grid sm:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
        {preview.photoUrl && (
          <div className="relative bg-creme">
            {/* A URL vem do upload da loja (local ou bucket): <img> simples. */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={preview.photoUrl}
              alt={labels.approvalPhotoAlt}
              className="aspect-[4/5] size-full object-cover"
            />
          </div>
        )}

        <div className="flex flex-col gap-4 p-5 sm:p-6">
          <div>
            <p className="flex items-center gap-1.5 text-xs font-medium uppercase tracking-[0.14em] text-dourado">
              <Sparkles className="size-3.5" /> {labels.approvalEyebrow}
            </p>
            <h2 id="aprovacao-titulo" className="mt-1.5 font-serif text-2xl leading-tight text-vinho">
              {state === 'approved'
                ? labels.approvedTitle
                : state === 'changes_requested'
                  ? labels.changesTitle
                  : state === 'expired'
                    ? labels.expiredTitle
                    : labels.approvalTitle}
            </h2>
          </div>

          {preview.storeNote && (
            <figure className="rounded-xl bg-creme/70 px-4 py-3 text-sm text-foreground">
              <Quote className="mb-1 size-4 text-dourado" aria-hidden />
              <blockquote className="italic">{preview.storeNote}</blockquote>
              <figcaption className="mt-1 text-xs text-texto-suave">{labels.approvalStoreNote}</figcaption>
            </figure>
          )}

          {state === 'awaiting' && (
            <>
              <div>
                <p className="flex items-center gap-1.5 text-sm font-medium text-foreground">
                  <Clock className="size-4 text-vinho" />
                  {interpolate(labels.approvalCountdown, { time: clock(left) })}
                </p>
                <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-border" aria-hidden>
                  <div
                    className="h-full rounded-full bg-vinho transition-[width] duration-1000 ease-linear"
                    style={{ width: `${progress * 100}%` }}
                  />
                </div>
                <p className="mt-1.5 text-xs text-texto-suave">
                  {preview.onTimeout === 'ship' ? labels.approvalTimeoutShip : labels.approvalTimeoutHold}
                </p>
              </div>

              {mode === 'idle' ? (
                <div className="flex flex-col gap-2 sm:flex-row">
                  <Button className="flex-1" disabled={busy} onClick={() => void decide(true)}>
                    {busy ? <LoaderCircle className="size-4 animate-spin" /> : <Check className="size-4" />}
                    {labels.approve}
                  </Button>
                  <Button variant="outline" className="flex-1" disabled={busy} onClick={() => setMode('changes')}>
                    <PenLine className="size-4" /> {labels.requestChanges}
                  </Button>
                </div>
              ) : (
                <form
                  className="space-y-2"
                  onSubmit={(event) => {
                    event.preventDefault()
                    void decide(false)
                  }}
                >
                  <label htmlFor="ajuste-buque" className="text-sm font-medium text-foreground">
                    {labels.changesLabel}
                  </label>
                  <textarea
                    id="ajuste-buque"
                    required
                    minLength={3}
                    maxLength={1000}
                    rows={3}
                    value={comment}
                    onChange={(event) => setComment(event.target.value)}
                    placeholder={labels.changesPlaceholder}
                    className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground outline-none focus-visible:ring-2 focus-visible:ring-vinho/40"
                  />
                  <div className="flex flex-col gap-2 sm:flex-row">
                    <Button type="submit" className="flex-1" disabled={busy || comment.trim().length < 3}>
                      {busy && <LoaderCircle className="size-4 animate-spin" />}
                      {labels.sendChanges}
                    </Button>
                    <Button type="button" variant="ghost" disabled={busy} onClick={() => setMode('idle')}>
                      {labels.back}
                    </Button>
                  </div>
                </form>
              )}
            </>
          )}

          {state === 'approved' && <p className="text-sm text-texto-suave">{labels.approvedText}</p>}
          {state === 'changes_requested' && <p className="text-sm text-texto-suave">{labels.changesText}</p>}
          {state === 'expired' && (
            <p className="text-sm text-texto-suave">
              {preview.onTimeout === 'ship' ? labels.expiredShipText : labels.expiredHoldText}
            </p>
          )}
          {preview.customerComment && state !== 'awaiting' && (
            <p className="rounded-lg border border-border px-3 py-2 text-sm text-foreground">
              {interpolate(labels.yourComment, { comment: preview.customerComment })}
            </p>
          )}

          {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        </div>
      </div>
    </section>
  )
}
