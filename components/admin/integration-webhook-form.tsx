'use client'

import { useEffect, useState } from 'react'
import { LoaderCircle, RotateCw } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { FormField } from '@/components/ui/form-field'
import { FormSection } from '@/components/ui/form-section'
import { ToggleField } from '@/components/ui/toggle-field'
import { adminFetch } from '@/lib/api/admin-fetch'
import { useTranslations } from 'next-intl'
import { formatDateTime } from '@/lib/utils/format'

interface WebhookConfig {
  webhookUrl: string
  webhookActive: boolean
  webhookEvents: string[]
  hasSecret: boolean
  lastDeliveryAt?: string | null
  lastDeliveryError?: string
  secret?: string
}

/*
 * Só os nomes dos eventos. Os rótulos vivem em
 * `admin.integrations.webhooks.event.<evento>` — o nome é contrato com
 * quem consome o webhook, o rótulo é texto de tela.
 */
const EVENT_NAMES = [
  'order.created',
  'order.placed',
  'order.status_changed',
  'order.state-transitioned',
  'catalog.variant.created',
  'catalog.variant.updated',
  'catalog.variant.disabled',
  'catalog.variant.inventory-linked',
  'inventory.item.created',
  'inventory.item.updated',
  'inventory.item.disabled',
  'payment.intent.created',
  'payment.pending',
  'payment.paid',
  'payment.failed',
  'refund.requested',
  'refund.completed',
  'refund.failed',
  'payment.confirmed-manually',
  'payment.reconciliation-required',
  'inventory.balance.changed',
  'inventory.reconciliation.completed',
  'inventory.discrepancy.detected',
  'inventory.reservation.created',
  'inventory.reservation.committed',
  'inventory.reservation.released',
  'inventory.reservation.expired',
  'inventory.lot.consumed',
  'inventory.allocation.failed',
  'delivery.slot.reserved',
  'delivery.slot.released',
  'delivery.slot.capacity-changed',
  'delivery.blackout.created',
  'delivery.promise.quoted',
  'delivery.promise.accepted',
  'delivery.promise.expired',
  'availability.quote.failed',
  'checkout.started',
  'checkout.completed',
  'checkout.failed',
  'fulfillment.created',
  'fulfillment.scheduled',
  'fulfillment.dispatched',
  'fulfillment.delivered',
  'fulfillment.failed',
  'fulfillment.cancelled',
  'assembly.planned',
  'assembly.allocated',
  'assembly.started',
  'assembly.ready',
  'assembly.blocked',
  'assembly.cancelled',
  'material.consumed',
  'waste.recorded',
  'assembly.yield-calculated',
  'substitution.proposed',
  'substitution.approved',
  'substitution.rejected',
  'substitution.applied',
  'custom-quote.published',
  'custom-quote.accepted',
  'custom-quote.rejected',
  'custom-quote.expired',
  'custom-quote.converted',
] as const

export function IntegrationWebhookForm() {
  const t = useTranslations('admin.integrations')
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
    if (!response.ok) return setMessage(body.error ?? t('webhooks.saveFailed'))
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
      title={t('webhooks.title')}
      description={t.rich('webhooks.description', {
        code: (chunks) => (
          <code className="rounded bg-creme px-1">{chunks}</code>
        ),
      })}
    >
      <div className="space-y-4">
        <FormField id="webhook-url" label={t('webhooks.endpoint')}>
          <Input
            value={config.webhookUrl}
            onChange={(event) => setConfig({ ...config, webhookUrl: event.target.value })}
            placeholder="https://erp.exemplo.com/webhooks/flora"
            className="font-mono text-xs"
          />
        </FormField>

        <ToggleField
          id="webhook-active"
          label={t('webhooks.active')}
          checked={config.webhookActive}
          onCheckedChange={(checked) => setConfig({ ...config, webhookActive: checked })}
        />

        <div>
          <p className="mb-2 text-sm font-medium text-foreground">{t('webhooks.events')}</p>
          <div className="grid gap-3 sm:grid-cols-2">
            {EVENT_NAMES.map((event) => (
              <ToggleField
                key={event}
                id={`webhook-event-${event}`}
                label={t(`webhooks.event.${event}`)}
                checked={config.webhookEvents.includes(event)}
                onCheckedChange={(checked) => toggleEvent(event, checked)}
              />
            ))}
          </div>
        </div>

        {config.lastDeliveryAt && <p className="text-xs text-texto-suave">{t('webhooks.lastDelivery', { date: formatDateTime(config.lastDeliveryAt) })}</p>}
        {config.lastDeliveryError && <p className="text-xs text-destructive">{t('webhooks.lastError', { error: config.lastDeliveryError })}</p>}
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
