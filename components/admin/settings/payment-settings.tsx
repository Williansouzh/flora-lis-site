import { AlertTriangle, CreditCard, QrCode, ShieldCheck } from 'lucide-react'
import { Input } from '@/components/ui/input'
import { NativeSelect } from '@/components/ui/select'
import { FormField } from '@/components/ui/form-field'
import { FormSection, FormGrid, FormGridItem } from '@/components/ui/form-section'
import { ToggleField } from '@/components/ui/toggle-field'
import type { AdminAppSettings } from '@/types/settings'
import type { SettingsFormState } from './settings-form-model'
import { useTranslations } from 'next-intl'

interface Props {
  settings: AdminAppSettings
  form: SettingsFormState
  patch: (value: Partial<SettingsFormState>) => void
}

export function PaymentSettings({ settings, form, patch }: Props) {
  const t = useTranslations('admin.settings')
  return <>
    <FormSection title={t('pix.title')} description={t('pix.description')}>
      <div className="mb-4 flex items-center gap-2 text-bordo"><QrCode className="size-5" /></div>
      {!form.pixKey.trim() && (
        <div className="mb-4 flex items-start gap-2 rounded-lg border border-dourado/50 bg-dourado/10 p-3 text-sm text-bordo">
          <AlertTriangle className="mt-0.5 size-4 shrink-0" />
          <span>
            {t.rich('pix.missingWarning', {
              b: (chunks) => <strong>{chunks}</strong>,
            })}
          </span>
        </div>
      )}
      <FormGrid>
        <FormGridItem span={12}>
          <FormField id="pix-key" label={t('pix.key')} required helper={t('pix.keyHelper')}>
            <Input placeholder={t('pix.keyPlaceholder')} value={form.pixKey}
              onChange={(event) => patch({ pixKey: event.target.value })} maxLength={77} />
          </FormField>
        </FormGridItem>
        <FormGridItem span={8}>
          <FormField id="pix-receiver" label={t('pix.receiver')} helper={t('pix.receiverHelper')}>
            <Input placeholder={t('pix.receiverPlaceholder')} value={form.pixReceiverName}
              onChange={(event) => patch({ pixReceiverName: event.target.value })} maxLength={25} />
          </FormField>
        </FormGridItem>
        <FormGridItem span={4}>
          <FormField id="pix-city" label={t('pix.city')} helper={t('pix.cityHelper')}>
            <Input placeholder={t('pix.cityPlaceholder')} value={form.pixCity}
              onChange={(event) => patch({ pixCity: event.target.value })} maxLength={15} />
          </FormField>
        </FormGridItem>
      </FormGrid>
    </FormSection>

    <FormSection title={t('gateway.title')}>
      <div className="mb-4 flex items-center gap-2 text-bordo"><CreditCard className="size-5" /></div>
      <FormField id="payment-gateway" label={t('gateway.label')} helper={t('gateway.helper')} className="max-w-xs">
        <NativeSelect value={form.paymentGateway}
          onChange={(event) => patch({ paymentGateway: event.target.value as SettingsFormState['paymentGateway'] })}>
          <option value="none">{t('gateway.none')}</option>
          <option value="mercadopago">{t('gateway.mercadopago')}</option>
        </NativeSelect>
      </FormField>
      {form.paymentGateway === 'mercadopago' && <div className="mt-4 rounded-lg border border-dourado/40 bg-dourado/5 p-4 space-y-3">
        <div className="flex items-center gap-2 text-sm font-medium text-bordo"><ShieldCheck className="size-4" />
          {t('gateway.accessToken')}</div>
        <p className="text-xs text-texto-suave">Acesse: Mercado Pago → Desenvolvedores → Credenciais → Access Token de Produção.{' '}
          Configure o webhook: <code className="break-all rounded bg-creme px-1">https://SEU_DOMINIO/api/payments/webhook</code></p>
        {settings.mercadoPagoAccessTokenConfigured && !form.removeMpToken &&
          <p className="text-xs font-medium text-foreground">{t('gateway.tokenStored')}</p>}
        <Input
          aria-label={t('gateway.accessToken')}
          type="password"
          placeholder={settings.mercadoPagoAccessTokenConfigured && !form.removeMpToken
            ? 'Token salvo — digite para substituir' : 'APP_USR-...'}
          value={form.mpToken}
          onChange={(event) => patch({ mpToken: event.target.value, removeMpToken: false })}
        />
        {settings.mercadoPagoAccessTokenConfigured && <button type="button"
          className="inline-flex min-h-10 items-center text-xs font-medium text-destructive underline underline-offset-4"
          onClick={() => patch({ mpToken: '', removeMpToken: !form.removeMpToken })}>
          {form.removeMpToken ? 'Manter token salvo' : 'Remover token salvo'}
        </button>}
        {form.removeMpToken && <p className="text-xs text-destructive">{t('gateway.tokenWillBeRemoved')}</p>}
        <ToggleField
          id="mp-offline-fallback"
          label={t('gateway.allowOfflinePix')}
          description={t('gateway.allowOfflinePixHelper')}
          checked={form.mpOfflineFallback}
          onCheckedChange={(checked) => patch({ mpOfflineFallback: checked })}
        />
        {form.mpOfflineFallback && !form.pixKey.trim() &&
          <p role="alert" className="text-xs text-destructive">{t('gateway.needsPixKey')}</p>}
      </div>}
    </FormSection>
  </>
}
