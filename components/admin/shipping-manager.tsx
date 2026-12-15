'use client'

import { useState } from 'react'
import { useSearchParams } from 'next/navigation'
import { useTranslations } from 'next-intl'
import { LoaderCircle, PackageCheck, Unplug } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import { FormField } from '@/components/ui/form-field'
import { FormSection, FormGrid, FormGridItem } from '@/components/ui/form-section'
import { InputCEP } from '@/components/ui/input-cep'
import { NativeSelect } from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import { ToggleField } from '@/components/ui/toggle-field'
import { adminFetch } from '@/lib/api/admin-fetch'
import type {
  ShippingConnection,
  ShippingFallbackMode,
  ShippingSettings,
  ShippingSettingsResponse,
} from '@/types/shipping'

const BLANK: ShippingSettings = {
  enabled: false,
  originZip: '',
  senderName: '',
  senderEmail: '',
  senderPhone: '',
  senderDocument: '',
  street: '',
  number: '',
  complement: '',
  neighborhood: '',
  city: '',
  state: '',
  extraProductionDays: 0,
  defaultPackage: { weightGrams: null, heightCm: null, widthCm: null, lengthCm: null },
  enabledServices: [],
  fallbackMode: 'flat_rate',
  fallbackMessage: '',
  localZonePriority: 'both',
  nonCommercial: true,
  updatedAt: null,
}

/** Campo numérico opcional: vazio vira `null` (a API entende "sem valor"). */
function toNumberOrNull(value: string): number | null {
  const parsed = Number.parseInt(value, 10)
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null
}

/**
 * Frete nacional (Melhor Envio): conexão da conta do lojista e configuração.
 * A cobrança das etiquetas sai do saldo da conta DELE no Melhor Envio.
 */
export function ShippingManager({
  initialSettings,
  initialConnection,
  loadFailed = false,
}: {
  initialSettings: ShippingSettingsResponse | null
  initialConnection: ShippingConnection
  loadFailed?: boolean
}) {
  const t = useTranslations('admin.shipping')
  const returned = useSearchParams().get('melhorenvio')
  const [connection, setConnection] = useState(initialConnection)
  const [form, setForm] = useState<ShippingSettings>(initialSettings?.settings ?? BLANK)
  const [readiness, setReadiness] = useState(initialSettings?.readiness ?? [])
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null)
  const [connecting, setConnecting] = useState(false)
  const [connectionError, setConnectionError] = useState<string | null>(null)

  const set = <K extends keyof ShippingSettings>(key: K, value: ShippingSettings[K]) =>
    setForm((old) => ({ ...old, [key]: value }))
  const setPackage = (key: keyof ShippingSettings['defaultPackage'], value: string) =>
    setForm((old) => ({ ...old, defaultPackage: { ...old.defaultPackage, [key]: toNumberOrNull(value) } }))

  async function connect() {
    setConnecting(true)
    setConnectionError(null)
    try {
      const response = await adminFetch('/api/admin/shipping/connection/start', { method: 'POST' })
      const body = (await response.json().catch(() => null)) as { authorizeUrl?: string; error?: string } | null
      if (!response.ok || !body?.authorizeUrl) {
        setConnectionError(body?.error ?? t('connection.connectFailed'))
        setConnecting(false)
        return
      }
      // Sai do painel para a tela de autorização do Melhor Envio.
      window.location.assign(body.authorizeUrl)
    } catch {
      setConnectionError(t('connection.connectFailed'))
      setConnecting(false)
    }
  }

  async function disconnect() {
    setConnecting(true)
    setConnectionError(null)
    const response = await adminFetch('/api/admin/shipping/connection', { method: 'DELETE' }).catch(() => null)
    if (!response?.ok) {
      setConnectionError(t('connection.disconnectFailed'))
    } else {
      setConnection({ ...connection, connected: false, status: '', connectedAt: null, accessExpiresAt: null, refreshExpiresAt: null })
    }
    setConnecting(false)
  }

  async function save() {
    setSaving(true)
    setMessage(null)
    try {
      const response = await adminFetch('/api/admin/shipping/settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form),
      })
      const body = (await response.json().catch(() => null)) as (ShippingSettingsResponse & { error?: string }) | null
      if (!response.ok || !body?.settings) {
        setMessage({ ok: false, text: body?.error ?? t('settings.saveFailed') })
      } else {
        setForm(body.settings)
        setReadiness(body.readiness ?? [])
        setMessage({ ok: true, text: t('settings.saved') })
      }
    } catch {
      setMessage({ ok: false, text: t('settings.saveFailed') })
    }
    setSaving(false)
  }

  const needsReauth = connection.status === 'needs_reauth'
  const statusLabel = connection.connected ? t('connection.connected') : needsReauth ? t('connection.needsReauth') : t('connection.notConnected')

  return (
    <div className="space-y-6">
      {loadFailed && (
        <p role="alert" className="rounded-md bg-destructive/10 px-4 py-3 text-sm text-destructive">{t('loadFailed')}</p>
      )}
      {returned === 'connected' && (
        <p role="status" className="rounded-md bg-musgo/10 px-4 py-3 text-sm text-musgo">{t('connection.returnConnected')}</p>
      )}
      {returned === 'error' && (
        <p role="alert" className="rounded-md bg-destructive/10 px-4 py-3 text-sm text-destructive">{t('connection.returnError')}</p>
      )}

      <FormSection title={t('connection.title')} description={t('connection.description')}>
        <div className="flex flex-col gap-4 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
          <div className="min-w-0 space-y-1">
            <div className="flex items-center gap-2">
              <PackageCheck className="size-5 text-muted-foreground" aria-hidden />
              <Badge variant={connection.connected ? 'sucesso' : needsReauth ? 'alerta' : 'neutral'}>{statusLabel}</Badge>
            </div>
            {connection.connected && connection.connectedAt && (
              <p className="text-sm text-muted-foreground">
                {t('connection.since', { date: new Date(connection.connectedAt).toLocaleDateString() })}
              </p>
            )}
            {connection.environment === 'sandbox' && (
              <p className="text-xs text-muted-foreground">{t('connection.environmentSandbox')}</p>
            )}
            {!connection.configured && <p className="text-sm text-destructive">{t('connection.notConfigured')}</p>}
          </div>
          <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap [&>button]:h-11 sm:[&>button]:h-8">
            {connection.configured && (
              <Button type="button" onClick={() => void connect()} disabled={connecting}>
                {connecting && <LoaderCircle className="size-4 animate-spin" aria-hidden />}
                {connection.connected ? t('connection.reconnect') : needsReauth ? t('connection.reconnect') : t('connection.connect')}
              </Button>
            )}
            {connection.connected && (
              <Button type="button" variant="outline" onClick={() => void disconnect()} disabled={connecting}>
                <Unplug className="size-4" aria-hidden />
                {t('connection.disconnect')}
              </Button>
            )}
          </div>
        </div>
        {connectionError && <p role="alert" className="mt-3 break-words text-sm text-destructive">{connectionError}</p>}
      </FormSection>

      <form
        className="space-y-6"
        onSubmit={(event) => {
          event.preventDefault()
          void save()
        }}
      >
        <FormSection title={t('settings.title')}>
          <ToggleField
            id="shipping-enabled"
            label={t('settings.enabled')}
            description={t('settings.enabledHelper')}
            checked={form.enabled}
            onCheckedChange={(value) => set('enabled', value)}
          />
          {readiness.length > 0 && (
            <div className="mt-4 rounded-lg border border-dourado/40 bg-dourado/5 p-3 text-sm">
              <p className="font-medium">{t('settings.pending')}</p>
              <ul className="mt-1 list-disc space-y-1 break-words pl-5 text-muted-foreground">
                {readiness.map((item) => <li key={item}>{item}</li>)}
              </ul>
            </div>
          )}
        </FormSection>

        <FormSection title={t('settings.origin')} description={t('settings.originHelper')}>
          <FormGrid>
            <FormGridItem>
              <FormField id="shipping-origin-zip" label={t('settings.originZip')}>
                <InputCEP
                  id="shipping-origin-zip"
                  value={form.originZip}
                  onChange={(value) => set('originZip', value)}
                  onResolved={(address) =>
                    setForm((old) => ({
                      ...old,
                      street: address.street || old.street,
                      neighborhood: address.neighborhood || old.neighborhood,
                      city: address.city || old.city,
                      state: address.state || old.state,
                    }))
                  }
                />
              </FormField>
            </FormGridItem>
            <FormGridItem>
              <FormField id="shipping-sender-name" label={t('settings.senderName')}>
                <Input id="shipping-sender-name" value={form.senderName} onChange={(event) => set('senderName', event.target.value)} />
              </FormField>
            </FormGridItem>
            <FormGridItem>
              <FormField id="shipping-sender-document" label={t('settings.senderDocument')}>
                <Input id="shipping-sender-document" inputMode="numeric" value={form.senderDocument} onChange={(event) => set('senderDocument', event.target.value)} />
              </FormField>
            </FormGridItem>
            <FormGridItem>
              <FormField id="shipping-sender-email" label={t('settings.senderEmail')}>
                <Input id="shipping-sender-email" type="email" value={form.senderEmail} onChange={(event) => set('senderEmail', event.target.value)} />
              </FormField>
            </FormGridItem>
            <FormGridItem>
              <FormField id="shipping-sender-phone" label={t('settings.senderPhone')}>
                <Input id="shipping-sender-phone" type="tel" value={form.senderPhone} onChange={(event) => set('senderPhone', event.target.value)} />
              </FormField>
            </FormGridItem>
            <FormGridItem>
              <FormField id="shipping-street" label={t('settings.street')}>
                <Input id="shipping-street" value={form.street} onChange={(event) => set('street', event.target.value)} />
              </FormField>
            </FormGridItem>
            <FormGridItem>
              <FormField id="shipping-number" label={t('settings.number')}>
                <Input id="shipping-number" value={form.number} onChange={(event) => set('number', event.target.value)} />
              </FormField>
            </FormGridItem>
            <FormGridItem>
              <FormField id="shipping-complement" label={t('settings.complement')}>
                <Input id="shipping-complement" value={form.complement} onChange={(event) => set('complement', event.target.value)} />
              </FormField>
            </FormGridItem>
            <FormGridItem>
              <FormField id="shipping-neighborhood" label={t('settings.neighborhood')}>
                <Input id="shipping-neighborhood" value={form.neighborhood} onChange={(event) => set('neighborhood', event.target.value)} />
              </FormField>
            </FormGridItem>
            <FormGridItem>
              <FormField id="shipping-city" label={t('settings.city')}>
                <Input id="shipping-city" value={form.city} onChange={(event) => set('city', event.target.value)} />
              </FormField>
            </FormGridItem>
            <FormGridItem>
              <FormField id="shipping-state" label={t('settings.state')}>
                <Input id="shipping-state" maxLength={2} value={form.state} onChange={(event) => set('state', event.target.value.toUpperCase())} />
              </FormField>
            </FormGridItem>
          </FormGrid>
        </FormSection>

        <FormSection title={t('settings.production')} description={t('settings.packageHelper')}>
          <FormGrid className="grid-cols-2 gap-x-3 sm:grid-cols-12">
            <FormGridItem className="col-span-2 sm:col-span-12">
              <FormField id="shipping-extra-days" label={t('settings.extraDays')} helper={t('settings.extraDaysHelper')}>
                <Input
                  id="shipping-extra-days"
                  type="number"
                  min={0}
                  max={60}
                  value={form.extraProductionDays}
                  onChange={(event) => set('extraProductionDays', Math.max(0, Number.parseInt(event.target.value, 10) || 0))}
                />
              </FormField>
            </FormGridItem>
            {([
              ['weightGrams', 'weight'],
              ['heightCm', 'height'],
              ['widthCm', 'width'],
              ['lengthCm', 'length'],
            ] as const).map(([key, label]) => (
              <FormGridItem key={key} className="col-span-1 sm:col-span-12">
                <FormField id={`shipping-package-${key}`} label={t(`settings.${label}`)}>
                  <Input
                    id={`shipping-package-${key}`}
                    type="number"
                    min={1}
                    value={form.defaultPackage[key] ?? ''}
                    onChange={(event) => setPackage(key, event.target.value)}
                  />
                </FormField>
              </FormGridItem>
            ))}
          </FormGrid>
        </FormSection>

        <FormSection title={t('settings.rules')}>
          <div className="space-y-4">
            <FormField id="shipping-fallback" label={t('settings.fallback')}>
              <NativeSelect id="shipping-fallback" value={form.fallbackMode} onChange={(event) => set('fallbackMode', event.target.value as ShippingFallbackMode)}>
                <option value="flat_rate">{t('settings.fallbackFlat')}</option>
                <option value="message">{t('settings.fallbackMessage')}</option>
              </NativeSelect>
            </FormField>
            <FormField id="shipping-fallback-text" label={t('settings.fallbackText')}>
              <Textarea id="shipping-fallback-text" rows={2} maxLength={300} value={form.fallbackMessage} onChange={(event) => set('fallbackMessage', event.target.value)} />
            </FormField>
            <FormField id="shipping-local-zone" label={t('settings.localZone')}>
              <NativeSelect id="shipping-local-zone" value={form.localZonePriority} onChange={(event) => set('localZonePriority', event.target.value as ShippingSettings['localZonePriority'])}>
                <option value="both">{t('settings.localBoth')}</option>
                <option value="local_only">{t('settings.localOnly')}</option>
              </NativeSelect>
            </FormField>
            <ToggleField
              id="shipping-non-commercial"
              label={t('settings.nonCommercial')}
              description={t('settings.nonCommercialHelper')}
              checked={form.nonCommercial}
              onCheckedChange={(value) => set('nonCommercial', value)}
            />
          </div>
        </FormSection>

        <div className="sticky bottom-0 z-10 -mx-4 flex flex-col-reverse gap-3 border-t border-border bg-background/95 px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur sm:static sm:mx-0 sm:flex-row sm:items-center sm:gap-4 sm:border-0 sm:bg-transparent sm:p-0 sm:backdrop-blur-none">
          <Button type="submit" disabled={saving} className="h-11 w-full sm:h-8 sm:w-auto">
            {saving && <LoaderCircle className="size-4 animate-spin" aria-hidden />}
            {saving ? t('settings.saving') : t('settings.save')}
          </Button>
          {message && (
            <p role={message.ok ? 'status' : 'alert'} className={message.ok ? 'break-words text-sm text-musgo' : 'break-words text-sm text-destructive'}>{message.text}</p>
          )}
        </div>
      </form>
    </div>
  )
}
