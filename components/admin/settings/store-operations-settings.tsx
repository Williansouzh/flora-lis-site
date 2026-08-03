import { MessageCircle } from 'lucide-react'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { NativeSelect } from '@/components/ui/select'
import { formatCurrency } from '@/lib/utils/format'
import type { AdminAppSettings } from '@/types/settings'
import type { SettingsFormState } from './settings-form-model'

interface ProductOption { id: string; name: string; stock: number }

interface Props {
  settings: AdminAppSettings
  form: SettingsFormState
  products?: ProductOption[]
  patch: (value: Partial<SettingsFormState>) => void
}

export function StoreOperationsSettings({ settings, form, products, patch }: Props) {
  return <>
    <section className="rounded-xl border border-border bg-background p-6 space-y-4">
      <h2 className="font-heading text-lg text-foreground">Cartão com mensagem</h2>
      <p className="text-sm text-texto-suave">
        Preço adicional cobrado quando o cliente solicita um cartão personalizado. Atual:{' '}
        <strong>{formatCurrency(settings.giftCardPrice)}</strong>.
      </p>
      <div className="w-48">
        <Label htmlFor="gift-card-price">Preço (R$)</Label>
        <div className="relative">
          <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm text-texto-suave">R$</span>
          <Input id="gift-card-price" className="pl-9" value={form.priceInput}
            onChange={(event) => patch({ priceInput: event.target.value })} placeholder="5,90" inputMode="decimal" />
        </div>
      </div>
    </section>

    <section className="rounded-xl border border-border bg-background p-6 space-y-4">
      <h2 className="font-heading text-lg text-foreground">Entrega</h2>
      <p className="text-sm text-texto-suave">
        Taxa cobrada em pedidos com entrega. Use R$ 0,00 para frete grátis. Atual:{' '}
        <strong>{formatCurrency(settings.deliveryFee ?? 0)}</strong>.
      </p>
      <div className="w-48">
        <Label htmlFor="delivery-fee">Taxa de entrega (R$)</Label>
        <div className="relative">
          <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm text-texto-suave">R$</span>
          <Input id="delivery-fee" className="pl-9" value={form.deliveryFeeInput}
            onChange={(event) => patch({ deliveryFeeInput: event.target.value })} placeholder="15,00" inputMode="decimal" />
        </div>
      </div>
      <div>
        <Label htmlFor="delivery-cutoff">Hora de corte para entrega no mesmo dia (0–23h)</Label>
        <p className="mb-2 text-xs text-texto-suave">Após este horário, o cliente não poderá selecionar o dia atual como data de entrega.</p>
        <Input id="delivery-cutoff" type="number" min={0} max={23} value={form.deliveryCutoff}
          onChange={(event) => patch({ deliveryCutoff: event.target.value })} className="w-24" />
      </div>
      <div>
        <Label htmlFor="daily-pick">Arranjo do dia</Label>
        <p className="mb-2 text-xs text-texto-suave">
          Destacado no topo do site com uma contagem regressiva até a hora de corte acima. Escolha manual:
          o rótulo promete curadoria, então nada é sorteado automaticamente. Sem produto escolhido, a seção não aparece.
        </p>
        <NativeSelect id="daily-pick" value={form.dailyPick}
          onChange={(event) => patch({ dailyPick: event.target.value })} className="max-w-md">
          <option value="">Nenhum (ocultar a seção)</option>
          {(products ?? []).map((product) => <option key={product.id} value={product.id}>
            {product.name}{product.stock <= 0 ? ' — esgotado' : ''}
          </option>)}
        </NativeSelect>
        {form.dailyPick && !products?.some((product) => product.id === form.dailyPick) &&
          <p className="mt-2 text-xs text-destructive">O produto selecionado não está mais ativo — a seção está oculta no site.</p>}
      </div>
    </section>

    <section className="rounded-xl border border-border bg-background p-6 space-y-4">
      <div className="flex items-center gap-2">
        <MessageCircle className="size-5 text-green-600" />
        <h2 className="font-heading text-lg text-foreground">WhatsApp</h2>
      </div>
      <div>
        <Label htmlFor="whatsapp-number">Número da loja (formato internacional, somente dígitos)</Label>
        <p className="mb-2 text-xs text-texto-suave">Exibido no botão flutuante do site e nos links de confirmação. Ex: 5511999999999</p>
        <Input id="whatsapp-number" placeholder="5511999999999" value={form.whatsappNumber}
          onChange={(event) => patch({ whatsappNumber: event.target.value.replace(/\D/g, '') })}
          inputMode="numeric" className="max-w-xs" />
      </div>
    </section>
  </>
}
