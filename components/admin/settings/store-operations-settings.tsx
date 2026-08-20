import { MessageCircle } from 'lucide-react'
import { Input } from '@/components/ui/input'
import { NativeSelect } from '@/components/ui/select'
import { FormField } from '@/components/ui/form-field'
import { FormSection, FormGrid, FormGridItem } from '@/components/ui/form-section'
import { InputCurrency } from '@/components/ui/input-currency'
import { formatCurrency } from '@/lib/utils/format'
import type { AdminAppSettings } from '@/types/settings'
import type { SettingsFormState } from './settings-form-model'
import { isSoldOut } from '@/lib/product-availability'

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
  return <>
    <FormSection title="Cartão com mensagem" description={<>Preço adicional cobrado quando o cliente solicita um cartão personalizado. Atual: <strong>{formatCurrency(settings.giftCardPrice)}</strong>.</>}>
      <div className="w-48">
        <FormField id="gift-card-price" label="Preço (R$)">
          <InputCurrency
            value={toCents(form.priceInput)}
            onChange={(cents) => patch({ priceInput: fromCents(cents) })}
          />
        </FormField>
      </div>
    </FormSection>

    <FormSection title="Entrega">
      <FormGrid>
        <FormGridItem span={4}>
          <FormField id="delivery-fee" label="Taxa de entrega" helper="R$ 0,00 = frete grátis.">
            <InputCurrency
              value={toCents(form.deliveryFeeInput)}
              onChange={(cents) => patch({ deliveryFeeInput: fromCents(cents) })}
            />
          </FormField>
        </FormGridItem>
        <FormGridItem span={4}>
          <FormField id="delivery-cutoff" label="Hora de corte (0–23h)" helper="Após este horário, o cliente não pode escolher entrega no mesmo dia.">
            <Input type="number" min={0} max={23} value={form.deliveryCutoff}
              onChange={(event) => patch({ deliveryCutoff: event.target.value })} />
          </FormField>
        </FormGridItem>
        <FormGridItem span={12}>
          <FormField id="daily-pick" label="Arranjo do dia" helper="Destacado no topo do site com contagem regressiva até a hora de corte. Escolha manual — sem produto escolhido, a seção não aparece.">
            <NativeSelect value={form.dailyPick}
              onChange={(event) => patch({ dailyPick: event.target.value })}>
              <option value="">Nenhum (ocultar a seção)</option>
              {(products ?? []).map((product) => (
                <option key={product.id} value={product.id}>
                  {product.name}{isSoldOut(product) ? ' — esgotado' : ''}
                </option>
              ))}
            </NativeSelect>
          </FormField>
          {form.dailyPick && !products?.some((product) => product.id === form.dailyPick) &&
            <p className="mt-2 text-xs text-destructive">O produto selecionado não está mais ativo — a seção está oculta no site.</p>}
        </FormGridItem>
      </FormGrid>
    </FormSection>

    <FormSection title="WhatsApp">
      <div className="mb-4 flex items-center gap-2 text-green-600"><MessageCircle className="size-5" /></div>
      <FormField id="whatsapp-number" label="Número da loja" helper="Formato internacional, somente dígitos. Exibido no botão flutuante do site e nos links de confirmação. Ex: 5511999999999" className="max-w-xs">
        <Input placeholder="5511999999999" value={form.whatsappNumber}
          onChange={(event) => patch({ whatsappNumber: event.target.value.replace(/\D/g, '') })}
          inputMode="numeric" />
      </FormField>
    </FormSection>
  </>
}
