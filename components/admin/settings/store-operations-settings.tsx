import { Camera, MessageCircle } from 'lucide-react'
import { ToggleField } from '@/components/ui/toggle-field'
import { Input } from '@/components/ui/input'
import { NativeSelect } from '@/components/ui/select'
import { FormField } from '@/components/ui/form-field'
import { FormSection, FormGrid, FormGridItem } from '@/components/ui/form-section'
import { InputCurrency } from '@/components/ui/input-currency'
import { formatCurrency } from '@/lib/utils/format'
import type { AdminAppSettings } from '@/types/settings'
import type { SettingsFormState } from './settings-form-model'
import { isSoldOut } from '@/lib/product-availability'
import { useTranslations } from 'next-intl'
import { GiftCardTemplatesField } from './gift-card-templates-field'

interface ProductOption { id: string; name: string; stock: number }

interface Props {
  settings: AdminAppSettings
  form: SettingsFormState
  products?: ProductOption[]
  patch: (value: Partial<SettingsFormState>) => void
}

/** `SettingsFormState` guarda preço/taxa como string em reais (contrato já testado
 * em `settings-form-model.test.ts`) — o `InputCurrency` trabalha em centavos, então
 * a conversão acontece só aqui, na borda entre os dois. */
function toCents(input: string): number | undefined {
  const value = Math.round(Number.parseFloat(input.replace(',', '.')) * 100)
  return Number.isNaN(value) ? undefined : value
}
function fromCents(cents: number | undefined): string {
  return cents != null ? (cents / 100).toFixed(2).replace('.', ',') : ''
}

export function StoreOperationsSettings({ settings, form, products, patch }: Props) {
  const t = useTranslations('admin.settings')
  return <>
    <FormSection title={t('giftCard.title')}
      description={t.rich('giftCard.description', {
        price: formatCurrency(settings.giftCardPrice),
        b: (chunks) => <strong>{chunks}</strong>,
      })}>
      <div className="w-48">
        <FormField id="gift-card-price" label={t('giftCard.price')}>
          <InputCurrency
            value={toCents(form.priceInput)}
            onChange={(cents) => patch({ priceInput: fromCents(cents) })}
          />
        </FormField>
      </div>
      <div className="mt-6">
        <GiftCardTemplatesField
          templates={form.giftCardTemplates}
          onChange={(giftCardTemplates) => patch({ giftCardTemplates })}
        />
      </div>
    </FormSection>

    <FormSection title={t('delivery.title')}>
      <FormGrid>
        <FormGridItem span={4}>
          <FormField id="delivery-fee" label={t('delivery.fee')} helper={t('delivery.feeHelper')}>
            <InputCurrency
              value={toCents(form.deliveryFeeInput)}
              onChange={(cents) => patch({ deliveryFeeInput: fromCents(cents) })}
            />
          </FormField>
        </FormGridItem>
        <FormGridItem span={4}>
          <FormField id="delivery-cutoff" label={t('delivery.cutoff')} helper={t('delivery.cutoffHelper')}>
            <Input type="number" min={0} max={23} value={form.deliveryCutoff}
              onChange={(event) => patch({ deliveryCutoff: event.target.value })} />
          </FormField>
        </FormGridItem>
        <FormGridItem span={12}>
          <FormField id="daily-pick" label={t('dailyPick.label')} helper={t('dailyPick.helper')}>
            <NativeSelect value={form.dailyPick}
              onChange={(event) => patch({ dailyPick: event.target.value })}>
              <option value="">{t('dailyPick.none')}</option>
              {(products ?? []).map((product) => (
                <option key={product.id} value={product.id}>
                  {product.name}{isSoldOut(product) ? ' — esgotado' : ''}
                </option>
              ))}
            </NativeSelect>
          </FormField>
          {form.dailyPick && !products?.some((product) => product.id === form.dailyPick) &&
            <p className="mt-2 text-xs text-destructive">{t('dailyPick.inactive')}</p>}
        </FormGridItem>
      </FormGrid>
    </FormSection>

    <FormSection title={t('bouquetApproval.title')} description={t('bouquetApproval.description')}>
      <div className="mb-4 flex items-center gap-2 text-vinho"><Camera className="size-5" /></div>
      <ToggleField
        id="bouquet-approval"
        label={t('bouquetApproval.enable')}
        description={t('bouquetApproval.enableHelper')}
        checked={form.bouquetApproval}
        onCheckedChange={(checked) => patch({ bouquetApproval: checked })}
      />
      {form.bouquetApproval && <FormGrid>
        <FormGridItem span={4}>
          <FormField id="bouquet-window" label={t('bouquetApproval.window')} helper={t('bouquetApproval.windowHelper')}>
            <Input type="number" min={1} max={240} value={form.bouquetWindow}
              onChange={(event) => patch({ bouquetWindow: event.target.value })} />
          </FormField>
        </FormGridItem>
        <FormGridItem span={8}>
          <FormField id="bouquet-timeout" label={t('bouquetApproval.onTimeout')}>
            <NativeSelect value={form.bouquetOnTimeout}
              onChange={(event) => patch({ bouquetOnTimeout: event.target.value === 'hold' ? 'hold' : 'ship' })}>
              <option value="ship">{t('bouquetApproval.ship')}</option>
              <option value="hold">{t('bouquetApproval.hold')}</option>
            </NativeSelect>
          </FormField>
        </FormGridItem>
      </FormGrid>}
    </FormSection>

    <FormSection title={t('whatsapp.title')}>
      <div className="mb-4 flex items-center gap-2 text-green-600"><MessageCircle className="size-5" /></div>
      <FormField id="whatsapp-number" label={t('whatsapp.number')} helper={t('whatsapp.numberHelper')} className="max-w-xs">
        <Input placeholder={t('whatsapp.numberPlaceholder')} value={form.whatsappNumber}
          onChange={(event) => patch({ whatsappNumber: event.target.value.replace(/\D/g, '') })}
          inputMode="numeric" />
      </FormField>
    </FormSection>
  </>
}
