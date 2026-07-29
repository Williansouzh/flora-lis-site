'use client'

import { useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { ArrowRight, Check, Circle, LoaderCircle, Rocket } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { adminFetch } from '@/lib/api/admin-fetch'
import type { GoLiveStatus } from '@/lib/repositories/tenant.repository.api'

/**
 * Gate de go-live no dashboard. Enquanto a loja é rascunho, mostra o checklist
 * de pré-voo e o botão de publicar (travado até os obrigatórios ficarem
 * verdes). Publicada, vira uma faixa discreta com opção de despublicar. A
 * publicação de fato é validada NA API — o botão travado é só conveniência.
 */
export function GoLiveCard({ initial }: { initial: GoLiveStatus }) {
  const router = useRouter()
  const [status, setStatus] = useState<GoLiveStatus>(initial)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function act(method: 'POST' | 'DELETE') {
    setBusy(true)
    setError(null)
    try {
      const res = await adminFetch('/api/admin/go-live', { method })
      const body = (await res.json().catch(() => null)) as
        | GoLiveStatus
        | { message?: string }
        | null
      if (!res.ok) {
        throw new Error(
          (body && 'message' in body && body.message) ||
            'Não foi possível concluir. Tente de novo.',
        )
      }
      setStatus(body as GoLiveStatus)
      // A vitrine (e o restante do painel) leem `live` — refresca os RSC.
      router.refresh()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro inesperado.')
    } finally {
      setBusy(false)
    }
  }

  if (status.live) {
    return (
      <section className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-green-200 bg-green-50 p-4">
        <div className="flex items-center gap-2">
          <span className="flex size-8 items-center justify-center rounded-full bg-green-100 text-green-700">
            <Check className="size-4" />
          </span>
          <div>
            <p className="text-sm font-medium text-foreground">Loja no ar</p>
            <p className="text-xs text-texto-suave">
              Sua vitrine está publicada e visível para os clientes.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => act('DELETE')}
          disabled={busy}
          className="text-xs text-texto-suave underline underline-offset-2 hover:text-foreground disabled:opacity-50"
        >
          {busy ? 'Despublicando…' : 'Despublicar'}
        </button>
      </section>
    )
  }

  const required = status.items.filter((item) => item.required)
  const doneCount = required.filter((item) => item.done).length

  return (
    <section className="rounded-xl border border-dourado/40 bg-dourado/5 p-6">
      <div className="flex items-center gap-2">
        <Rocket className="size-5 text-dourado" />
        <h2 className="font-heading text-xl text-bordo">
          Publique sua loja
        </h2>
      </div>
      <p className="mt-1 text-sm text-texto-suave">
        Sua loja está em rascunho — os clientes veem “em preparação” até você
        publicar. Complete os passos obrigatórios ({doneCount}/{required.length})
        e coloque a vitrine no ar.
      </p>

      <ul className="mt-4 space-y-2">
        {status.items.map((item) => (
          <li
            key={item.key}
            className="flex items-center gap-3 rounded-lg border border-border bg-background p-3"
          >
            {item.done ? (
              <Check className="size-4 shrink-0 text-green-600" />
            ) : (
              <Circle className="size-4 shrink-0 text-texto-suave" />
            )}
            <span className="min-w-0 flex-1">
              <span className="flex items-center gap-2 text-sm font-medium text-foreground">
                {item.label}
                {!item.required && (
                  <span className="rounded-full bg-creme px-1.5 py-0.5 text-[0.625rem] uppercase tracking-wide text-texto-suave">
                    opcional
                  </span>
                )}
              </span>
              {!item.done && (
                <span className="block text-xs text-texto-suave">{item.hint}</span>
              )}
            </span>
            {!item.done && (
              <Link
                href={item.href}
                className="flex shrink-0 items-center gap-1 text-xs text-vinho hover:underline"
              >
                Resolver
                <ArrowRight className="size-3" />
              </Link>
            )}
          </li>
        ))}
      </ul>

      {error && <p className="mt-3 text-sm text-destructive">{error}</p>}

      <div className="mt-4 flex items-center gap-3">
        <Button onClick={() => act('POST')} disabled={busy || !status.ready}>
          {busy && <LoaderCircle className="size-4 animate-spin" />}
          Publicar loja
        </Button>
        {!status.ready && (
          <span className="text-xs text-texto-suave">
            Conclua os passos obrigatórios para liberar a publicação.
          </span>
        )}
      </div>
    </section>
  )
}
