'use client'

import { useState } from 'react'
import { FileCheck2, LoaderCircle, RefreshCw } from 'lucide-react'
import { adminFetch } from '@/lib/api/admin-fetch'
import type { Order } from '@/types/order'

const LABELS = {
  nao_fiscal: 'Não fiscal', pendente: 'Emissão pendente', autorizada: 'Autorizada',
  rejeitada: 'Rejeitada', cancelada: 'Cancelada',
}

export function FiscalOrderStatus({ order, onChanged }: { order: Order; onChanged: () => void }) {
  const [busy, setBusy] = useState(false)
  const fiscal = order.fiscal
  if (!fiscal || fiscal.status === 'nao_fiscal') return null
  async function retry() {
    setBusy(true)
    await adminFetch(`/api/admin/fiscal/orders/${order.id}/retry`, { method: 'POST' })
    setBusy(false); onChanged()
  }
  async function cancelFiscal() {
    const reason = window.prompt('Motivo do cancelamento fiscal (mínimo 15 caracteres):')
    if (!reason) return
    setBusy(true)
    const response = await adminFetch(`/api/admin/fiscal/orders/${order.id}/cancel`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ reason }),
    })
    setBusy(false)
    if (!response.ok) {
      const body = await response.json().catch(() => null) as { error?: string } | null
      window.alert(body?.error ?? 'Não foi possível cancelar o documento fiscal.')
    }
    onChanged()
  }
  return <div className="mt-4 rounded-lg border border-border bg-creme/30 p-3">
    <p className="flex items-center gap-2 font-medium"><FileCheck2 className="size-4 text-dourado" />Fiscal · {LABELS[fiscal.status]} · {fiscal.docType.toUpperCase()}</p>
    {fiscal.chave && <p className="mt-1 break-all text-xs text-texto-suave">Chave: {fiscal.chave}</p>}
    {fiscal.lastError && <p className="mt-1 text-xs text-destructive">{fiscal.lastError}</p>}
    <div className="mt-2 flex flex-wrap gap-2">{fiscal.danfeUrl && <a href={fiscal.danfeUrl} target="_blank" rel="noopener noreferrer" className="rounded border border-border px-3 py-1.5 text-xs font-semibold">DANFE</a>}{fiscal.xmlUrl && <a href={fiscal.xmlUrl} target="_blank" rel="noopener noreferrer" className="rounded border border-border px-3 py-1.5 text-xs font-semibold">XML</a>}{fiscal.status === 'rejeitada' && <button onClick={() => void retry()} disabled={busy} className="inline-flex items-center gap-1 rounded border border-border px-3 py-1.5 text-xs font-semibold">{busy ? <LoaderCircle className="size-3 animate-spin" /> : <RefreshCw className="size-3" />}Tentar novamente</button>}{fiscal.status === 'autorizada' && <button onClick={() => void cancelFiscal()} disabled={busy} className="rounded border border-destructive/40 px-3 py-1.5 text-xs font-semibold text-destructive">Cancelar documento</button>}</div>
  </div>
}
