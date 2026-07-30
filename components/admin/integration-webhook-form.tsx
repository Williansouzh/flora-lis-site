'use client'

import { useEffect, useState } from 'react'
import { LoaderCircle, RotateCw } from 'lucide-react'
import { adminFetch } from '@/lib/api/admin-fetch'

interface WebhookConfig {
  webhookUrl: string
  webhookActive: boolean
  webhookEvents: string[]
  hasSecret: boolean
  lastDeliveryAt?: string | null
  lastDeliveryError?: string
  secret?: string
}

export function IntegrationWebhookForm() {
  const [config, setConfig] = useState<WebhookConfig | null>(null)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  useEffect(() => {
    void adminFetch('/api/admin/integrations').then((r) => r.json()).then(setConfig)
  }, [])

  async function save(rotateSecret = false) {
    if (!config) return
    setBusy(true)
    setMessage('')
    const response = await adminFetch('/api/admin/integrations', {
      method: 'PUT',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        webhookUrl: config.webhookUrl,
        webhookActive: config.webhookActive,
        webhookEvents: config.webhookEvents,
        rotateSecret,
      }),
    })
    const body = await response.json() as WebhookConfig & { error?: string }
    setBusy(false)
    if (!response.ok) return setMessage(body.error ?? 'Não foi possível salvar.')
    setConfig(body)
    setMessage(body.secret
      ? `Novo segredo (copie agora): ${body.secret}`
      : 'Webhook salvo com sucesso.')
  }

  if (!config) return <div className="h-40 animate-pulse rounded-xl bg-creme" />
  return (
    <section className="rounded-xl border border-border bg-background p-5">
      <h2 className="font-semibold text-bordo">Webhooks de pedidos</h2>
      <p className="mt-1 text-sm text-texto-suave">
        POST JSON assinado em <code>x-flora-signature</code>, com retentativa exponencial.
      </p>
      <label className="mt-4 block text-sm font-medium">
        Endpoint HTTPS
        <input
          value={config.webhookUrl}
          onChange={(event) => setConfig({ ...config, webhookUrl: event.target.value })}
          placeholder="https://erp.exemplo.com/webhooks/flora"
          className="mt-1 h-11 w-full rounded-lg border border-border px-3 font-mono text-xs"
        />
      </label>
      <div className="mt-4 flex flex-wrap gap-5 text-sm">
        <label className="flex items-center gap-2">
          <input type="checkbox" checked={config.webhookActive} onChange={(e) => setConfig({ ...config, webhookActive: e.target.checked })} />
          Ativo
        </label>
        {[
          ['order.created', 'Pedido criado'],
          ['order.status_changed', 'Status alterado'],
        ].map(([event, label]) => (
          <label key={event} className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={config.webhookEvents.includes(event)}
              onChange={(e) => setConfig({
                ...config,
                webhookEvents: e.target.checked
                  ? [...config.webhookEvents, event]
                  : config.webhookEvents.filter((item) => item !== event),
              })}
            />
            {label}
          </label>
        ))}
      </div>
      {config.lastDeliveryAt && <p className="mt-3 text-xs text-texto-suave">Última entrega: {new Date(config.lastDeliveryAt).toLocaleString('pt-BR')}</p>}
      {config.lastDeliveryError && <p className="mt-2 text-xs text-destructive">Último erro: {config.lastDeliveryError}</p>}
      {message && <p className="mt-3 break-all rounded-lg bg-creme p-3 text-xs font-semibold">{message}</p>}
      <div className="mt-5 flex flex-wrap gap-2">
        <button disabled={busy} onClick={() => void save(false)} className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-vinho px-5 text-sm font-semibold text-white disabled:opacity-50">
          {busy && <LoaderCircle className="size-4 animate-spin" />} Salvar webhook
        </button>
        <button disabled={busy} onClick={() => void save(true)} className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-border px-4 text-sm font-semibold">
          <RotateCw className="size-4" /> {config.hasSecret ? 'Girar segredo' : 'Gerar segredo'}
        </button>
      </div>
    </section>
  )
}
