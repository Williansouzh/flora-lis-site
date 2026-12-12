'use client'

import { useState } from 'react'
import { useTranslations } from 'next-intl'
import { useRouter } from 'next/navigation'
import { ArrowDownCircle, ArrowUpCircle, LoaderCircle, Lock, Unlock } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { adminFetch } from '@/lib/api/admin-fetch'
import { formatCurrency, formatDateTime } from '@/lib/utils/format'
import type { CashSession } from '@/lib/repositories/cash-session.repository.api'

const toCents = (reais: string): number => {
  const n = Number(reais.replace(',', '.'))
  return reais.trim() && Number.isFinite(n) && n >= 0 ? Math.round(n * 100) : 0
}

export function CaixaPanel({
  initial,
  closed,
}: {
  initial: CashSession | null
  closed: CashSession[]
}) {
  const t = useTranslations('admin.register')
  const router = useRouter()
  const [session, setSession] = useState<CashSession | null>(initial)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function call(path: string, body: unknown): Promise<CashSession | null> {
    setBusy(true)
    setError(null)
    try {
      const res = await adminFetch(`/api/cash-sessions/${path}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      })
      const data = (await res.json().catch(() => null)) as
        | (CashSession & { error?: string })
        | { error?: string }
        | null
      if (!res.ok) throw new Error((data && 'error' in data && data.error) || 'Falhou. Tente de novo.')
      router.refresh()
      return data as CashSession
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro inesperado.')
      return null
    } finally {
      setBusy(false)
    }
  }

  const isOpen = session?.status === 'open'

  return (
    <div className="space-y-6">
      {!session || session.status === 'closed' ? (
        <>
          {session?.status === 'closed' && <ClosingSummary session={session} />}
          <OpenForm
            busy={busy}
            error={error}
            onOpen={async (float) => {
              const s = await call('open', { openingFloat: float })
              if (s) setSession(s)
            }}
          />
        </>
      ) : (
        isOpen && (
          <OpenSession
            session={session}
            busy={busy}
            error={error}
            onMovement={async (body) => {
              const s = await call('movement', body)
              if (s) setSession(s)
            }}
            onClose={async (counted) => {
              const s = await call('close', { countedCash: counted })
              if (s) setSession(s)
            }}
          />
        )
      )}

      {closed.length > 0 && <ClosedReport sessions={closed} />}
    </div>
  )
}

function OpenForm({
  busy,
  error,
  onOpen,
}: {
  busy: boolean
  error: string | null
  onOpen: (openingFloat: number) => void
}) {
  const t = useTranslations('admin.register')
  const [float, setFloat] = useState('')
  return (
    <section className="max-w-md rounded-xl border border-border bg-background p-6">
      <div className="mb-2 flex items-center gap-2">
        <Unlock className="size-5 text-dourado" />
        <h2 className="font-heading text-xl text-bordo">{t('open.title')}</h2>
      </div>
      <p className="mb-4 text-sm text-texto-suave">
        {t('open.hint')}
      </p>
      <Label htmlFor="opening-float">{t('open.float')}</Label>
      <Input
        id="opening-float"
        type="number"
        min="0"
        step="0.01"
        value={float}
        onChange={(e) => setFloat(e.target.value)}
        placeholder="0,00"
        className="max-w-40"
      />
      {error && <p className="mt-3 text-sm text-destructive">{error}</p>}
      <div className="mt-4">
        <Button onClick={() => onOpen(toCents(float))} disabled={busy || !float.trim()}>
          {busy && <LoaderCircle className="size-4 animate-spin" />}
          Abrir caixa
        </Button>
      </div>
    </section>
  )
}

function OpenSession({
  session,
  busy,
  error,
  onMovement,
  onClose,
}: {
  session: CashSession
  busy: boolean
  error: string | null
  onMovement: (b: { type: 'sangria' | 'suprimento'; amount: number; reason?: string }) => void
  onClose: (counted: number) => void
}) {
  const t = useTranslations('admin.register')
  const [mvType, setMvType] = useState<'sangria' | 'suprimento' | null>(null)
  const [mvAmount, setMvAmount] = useState('')
  const [mvReason, setMvReason] = useState('')
  const [closing, setClosing] = useState(false)
  const [counted, setCounted] = useState('')

  const rows = [
    { label: 'Fundo de troco', value: session.openingFloat },
    { label: 'Vendas em dinheiro', value: session.cashSales ?? 0 },
    ...session.movements.map((m) => ({
      label: t('opened.movementLabel', {
        type: m.type,
        reason: m.reason ? ` · ${m.reason}` : '',
      }),
      value: m.type === 'sangria' ? -m.amount : m.amount,
    })),
  ]

  return (
    <section className="rounded-xl border border-border bg-background p-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="flex size-8 items-center justify-center rounded-full bg-green-100 text-green-700">
            <Unlock className="size-4" />
          </span>
          <div>
            <h2 className="font-heading text-xl text-bordo">{t('opened.title')}</h2>
            <p className="text-xs text-texto-suave">
              {session.operatorName} · desde {formatDateTime(session.openedAt)}
            </p>
          </div>
        </div>
      </div>

      <ul className="mt-4 divide-y divide-border text-sm">
        {rows.map((r, i) => (
          <li key={i} className="flex justify-between py-1.5">
            <span className="text-texto-suave">{r.label}</span>
            <span className={`tabular-nums ${r.value < 0 ? 'text-destructive' : 'text-foreground'}`}>
              {formatCurrency(r.value)}
            </span>
          </li>
        ))}
        <li className="flex justify-between border-t border-border py-2 text-base font-semibold text-bordo">
          <span>{t('opened.expectedInDrawer')}</span>
          <span className="tabular-nums">{formatCurrency(session.expectedCash ?? 0)}</span>
        </li>
      </ul>

      {error && <p className="mt-3 text-sm text-destructive">{error}</p>}

      {/* Movimentos */}
      {mvType === null && !closing && (
        <div className="mt-4 flex flex-wrap gap-2">
          <Button variant="outline" size="sm" onClick={() => setMvType('sangria')}>
            <ArrowDownCircle className="size-4" /> {t('opened.withdrawal')}
          </Button>
          <Button variant="outline" size="sm" onClick={() => setMvType('suprimento')}>
            <ArrowUpCircle className="size-4" /> {t('opened.supply')}
          </Button>
          <Button variant="outline" size="sm" onClick={() => setClosing(true)} className="sm:ml-auto">
            <Lock className="size-4" /> {t('opened.close')}
          </Button>
        </div>
      )}

      {mvType && (
        <div className="mt-4 grid grid-cols-1 items-end gap-3 rounded-lg border border-border p-3 sm:grid-cols-[9rem_1fr_auto_auto]">
          <div>
            <Label htmlFor="mv-amount">{mvType === 'sangria' ? t('opened.withdraw') : t('opened.reinforce')}</Label>
            <Input id="mv-amount" type="number" inputMode="decimal" min="0" step="0.01" value={mvAmount}
              onChange={(e) => setMvAmount(e.target.value)} className="w-full" placeholder="0,00" />
          </div>
          <div className="min-w-0">
            <Label htmlFor="mv-reason">{t('opened.reason')}</Label>
            <Input id="mv-reason" value={mvReason} onChange={(e) => setMvReason(e.target.value)}
              placeholder={t('opened.reasonPlaceholder')} />
          </div>
          <Button size="sm" disabled={busy || toCents(mvAmount) <= 0}
            onClick={() => {
              onMovement({ type: mvType, amount: toCents(mvAmount), reason: mvReason.trim() || undefined })
              setMvType(null); setMvAmount(''); setMvReason('')
            }}>
            {t('opened.register')}
          </Button>
          <Button size="sm" variant="ghost" onClick={() => setMvType(null)} disabled={busy}>{t('opened.cancel')}</Button>
        </div>
      )}

      {closing && (
        <div className="mt-4 grid grid-cols-1 items-end gap-3 rounded-lg border border-dourado/40 bg-dourado/5 p-3 sm:grid-cols-[10rem_auto_auto]">
          <div>
            <Label htmlFor="counted">{t('opened.countedCash')}</Label>
            <Input id="counted" type="number" inputMode="decimal" min="0" step="0.01" value={counted}
              onChange={(e) => setCounted(e.target.value)} className="w-full" placeholder="0,00" />
          </div>
          <Button size="sm" disabled={busy || !counted.trim()} onClick={() => onClose(toCents(counted))}>
            {busy && <LoaderCircle className="size-4 animate-spin" />}
            Confirmar fechamento
          </Button>
          <Button size="sm" variant="ghost" onClick={() => setClosing(false)} disabled={busy}>{t('opened.cancel')}</Button>
        </div>
      )}
    </section>
  )
}

function ClosingSummary({ session }: { session: CashSession }) {
  const t = useTranslations('admin.register')
  const diff = session.difference ?? 0
  const tone = diff === 0 ? 'text-green-700' : diff > 0 ? 'text-foreground' : 'text-destructive'
  return (
    <section className="rounded-xl border border-border bg-background p-6">
      <div className="mb-3 flex items-center gap-2">
        <Lock className="size-5 text-texto-suave" />
        <h2 className="font-heading text-xl text-bordo">{t('closed.title')}</h2>
      </div>
      <ul className="space-y-1.5 text-sm">
        <li className="flex justify-between"><span className="text-texto-suave">{t('closed.expected')}</span><span className="tabular-nums">{formatCurrency(session.expectedCash ?? 0)}</span></li>
        <li className="flex justify-between"><span className="text-texto-suave">{t('closed.counted')}</span><span className="tabular-nums">{formatCurrency(session.countedCash ?? 0)}</span></li>
        <li className={`flex justify-between border-t border-border pt-2 font-semibold ${tone}`}>
          <span>Diferença {diff > 0 ? '(sobra)' : diff < 0 ? '(falta)' : ''}</span>
          <span className="tabular-nums">{formatCurrency(diff)}</span>
        </li>
      </ul>
    </section>
  )
}

function ClosedReport({ sessions }: { sessions: CashSession[] }) {
  const t = useTranslations('admin.register')
  return (
    <section className="rounded-xl border border-border bg-background p-4 sm:p-5">
      <h2 className="mb-3 font-heading text-lg text-bordo">{t('closed.recent')}</h2>
      {/* Mobile: cards empilhados */}
      <ul className="space-y-3 md:hidden">
        {sessions.map((s) => (
          <li key={s.id} className="rounded-lg border border-border bg-card p-3 text-sm">
            <div className="flex items-center justify-between gap-2">
              <span className="truncate font-medium text-foreground">{s.operatorName}</span>
              <span className="shrink-0 text-xs text-texto-suave">{s.closedAt ? formatDateTime(s.closedAt) : '—'}</span>
            </div>
            <dl className="mt-2 grid grid-cols-3 gap-2 border-t border-border/60 pt-2 text-xs">
              <div>
                <dt className="text-texto-suave">{t('closed.expected')}</dt>
                <dd className="mt-0.5 font-medium tabular-nums">{formatCurrency(s.expectedCash ?? 0)}</dd>
              </div>
              <div>
                <dt className="text-texto-suave">{t('closed.counted')}</dt>
                <dd className="mt-0.5 font-medium tabular-nums">{formatCurrency(s.countedCash ?? 0)}</dd>
              </div>
              <div className="text-right">
                <dt className="text-texto-suave">{t('closed.difference')}</dt>
                <dd className={`mt-0.5 font-semibold tabular-nums ${(s.difference ?? 0) < 0 ? 'text-destructive' : ''}`}>
                  {formatCurrency(s.difference ?? 0)}
                </dd>
              </div>
            </dl>
          </li>
        ))}
      </ul>
      {/* Desktop: tabela */}
      <div className="hidden overflow-x-auto md:block">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-xs uppercase tracking-wide text-texto-suave">
              <th className="py-1.5 pr-3">{t('closed.operator')}</th>
              <th className="py-1.5 pr-3">{t('closed.closedAt')}</th>
              <th className="py-1.5 pr-3 text-right">{t('closed.expected')}</th>
              <th className="py-1.5 pr-3 text-right">{t('closed.counted')}</th>
              <th className="py-1.5 text-right">{t('closed.difference')}</th>
            </tr>
          </thead>
          <tbody>
            {sessions.map((s) => (
              <tr key={s.id} className="border-t border-border">
                <td className="py-1.5 pr-3">{s.operatorName}</td>
                <td className="whitespace-nowrap py-1.5 pr-3 text-texto-suave">{s.closedAt ? formatDateTime(s.closedAt) : '—'}</td>
                <td className="whitespace-nowrap py-1.5 pr-3 text-right tabular-nums">{formatCurrency(s.expectedCash ?? 0)}</td>
                <td className="whitespace-nowrap py-1.5 pr-3 text-right tabular-nums">{formatCurrency(s.countedCash ?? 0)}</td>
                <td className={`whitespace-nowrap py-1.5 text-right tabular-nums ${(s.difference ?? 0) < 0 ? 'text-destructive' : ''}`}>
                  {formatCurrency(s.difference ?? 0)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  )
}
