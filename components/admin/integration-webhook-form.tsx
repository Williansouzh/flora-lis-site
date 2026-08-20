'use client'

import { useEffect, useState } from 'react'
import { LoaderCircle, RotateCw } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { FormField } from '@/components/ui/form-field'
import { FormSection } from '@/components/ui/form-section'
import { ToggleField } from '@/components/ui/toggle-field'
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

const EVENT_OPTIONS: [string, string][] = [
  ['order.created', 'Pedido criado'],
  ['order.placed', 'Pedido realizado (snapshot v1)'],
  ['order.status_changed', 'Status alterado'],
  ['order.state-transitioned', 'Transição de estado (v1)'],
  ['catalog.variant.created', 'Variação criada'],
  ['catalog.variant.updated', 'Variação atualizada'],
  ['catalog.variant.disabled', 'Variação desativada'],
  ['catalog.variant.inventory-linked', 'Variação vinculada ao inventário'],
  ['inventory.item.created', 'Item de inventário criado'],
  ['inventory.item.updated', 'Item de inventário atualizado'],
  ['inventory.item.disabled', 'Item de inventário desativado'],
  ['payment.intent.created', 'Cobrança aberta'],
  ['payment.pending', 'Cobrança aguardando pagamento'],
  ['payment.paid', 'Pagamento confirmado'],
  ['payment.failed', 'Pagamento recusado'],
  ['refund.requested', 'Devolução solicitada'],
  ['refund.completed', 'Devolução concluída'],
  ['refund.failed', 'Devolução recusada'],
  ['payment.confirmed-manually', 'Pix confirmado manualmente'],
  ['payment.reconciliation-required', 'Pagamento exige conciliação'],
  ['inventory.balance.changed', 'Saldo de estoque alterado'],
  ['inventory.reconciliation.completed', 'Conferência de estoque concluída'],
  ['inventory.discrepancy.detected', 'Divergência de estoque detectada'],
  ['inventory.reservation.created', 'Reserva de estoque criada'],
  ['inventory.reservation.committed', 'Reserva de estoque consumida'],
  ['inventory.reservation.released', 'Reserva de estoque liberada'],
  ['inventory.reservation.expired', 'Reserva de estoque expirada'],
  ['inventory.lot.consumed', 'Lote consumido (FEFO)'],
  ['inventory.allocation.failed', 'Alocação de lote sem cobertura'],
  ['delivery.slot.reserved', 'Vaga de entrega reservada'],
  ['delivery.slot.released', 'Vaga de entrega liberada'],
  ['delivery.slot.capacity-changed', 'Capacidade de entrega alterada'],
  ['delivery.blackout.created', 'Data de entrega bloqueada'],
  ['delivery.promise.quoted', 'Entrega cotada'],
  ['delivery.promise.accepted', 'Entrega prometida ao cliente'],
  ['delivery.promise.expired', 'Cotação de entrega expirada'],
  ['availability.quote.failed', 'Cotação sem material disponível'],
  ['checkout.started', 'Checkout iniciado'],
  ['checkout.completed', 'Checkout concluído'],
  ['checkout.failed', 'Checkout interrompido'],
  ['fulfillment.created', 'Execução criada'],
  ['fulfillment.scheduled', 'Execução agendada'],
  ['fulfillment.dispatched', 'Saiu para entrega'],
  ['fulfillment.delivered', 'Entrega concluída'],
  ['fulfillment.failed', 'Entrega falhou'],
  ['fulfillment.cancelled', 'Execução cancelada'],
  ['assembly.planned', 'Montagem planejada'],
  ['assembly.allocated', 'Material separado'],
  ['assembly.started', 'Montagem iniciada'],
  ['assembly.ready', 'Montagem pronta'],
  ['assembly.blocked', 'Montagem bloqueada'],
  ['assembly.cancelled', 'Montagem cancelada'],
  ['material.consumed', 'Material consumido'],
  ['waste.recorded', 'Perda registrada'],
  ['assembly.yield-calculated', 'Rendimento da montagem calculado'],
  ['substitution.proposed', 'Substituição proposta'],
  ['substitution.approved', 'Substituição aprovada'],
  ['substitution.rejected', 'Substituição recusada'],
  ['substitution.applied', 'Substituição aplicada'],
  ['custom-quote.published', 'Orçamento enviado'],
  ['custom-quote.accepted', 'Orçamento aceito'],
  ['custom-quote.rejected', 'Orçamento recusado'],
  ['custom-quote.expired', 'Orçamento vencido'],
  ['custom-quote.converted', 'Orçamento virou pedido'],
]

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

  function toggleEvent(event: string, checked: boolean) {
    if (!config) return
    setConfig({
      ...config,
      webhookEvents: checked
        ? [...config.webhookEvents, event]
        : config.webhookEvents.filter((item) => item !== event),
    })
  }

  return (
    <FormSection
      title="Webhooks"
      description={<>POST JSON assinado em <code className="rounded bg-creme px-1">x-flora-signature</code>, com retentativa exponencial.</>}
    >
      <div className="space-y-4">
        <FormField id="webhook-url" label="Endpoint HTTPS">
          <Input
            value={config.webhookUrl}
            onChange={(event) => setConfig({ ...config, webhookUrl: event.target.value })}
            placeholder="https://erp.exemplo.com/webhooks/flora"
            className="font-mono text-xs"
          />
        </FormField>

        <ToggleField
          id="webhook-active"
          label="Ativo"
          checked={config.webhookActive}
          onCheckedChange={(checked) => setConfig({ ...config, webhookActive: checked })}
        />

        <div>
          <p className="mb-2 text-sm font-medium text-foreground">Eventos enviados</p>
          <div className="grid gap-3 sm:grid-cols-2">
            {EVENT_OPTIONS.map(([event, label]) => (
              <ToggleField
                key={event}
                id={`webhook-event-${event}`}
                label={label}
                checked={config.webhookEvents.includes(event)}
                onCheckedChange={(checked) => toggleEvent(event, checked)}
              />
            ))}
          </div>
        </div>

        {config.lastDeliveryAt && <p className="text-xs text-texto-suave">Última entrega: {new Date(config.lastDeliveryAt).toLocaleString('pt-BR')}</p>}
        {config.lastDeliveryError && <p className="text-xs text-destructive">Último erro: {config.lastDeliveryError}</p>}
        {message && <p className="break-all rounded-lg bg-creme p-3 text-xs font-semibold">{message}</p>}

        <div className="flex flex-wrap gap-2">
          <Button onClick={() => void save(false)} disabled={busy}>
            {busy && <LoaderCircle className="size-4 animate-spin" />}
            Salvar webhook
          </Button>
          <Button variant="outline" onClick={() => void save(true)} disabled={busy}>
            <RotateCw className="size-4" />
            {config.hasSecret ? 'Girar segredo' : 'Gerar segredo'}
          </Button>
        </div>
      </div>
    </FormSection>
  )
}
