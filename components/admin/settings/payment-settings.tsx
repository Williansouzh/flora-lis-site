import { AlertTriangle, CreditCard, QrCode, ShieldCheck } from 'lucide-react'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { NativeSelect } from '@/components/ui/select'
import type { AdminAppSettings } from '@/types/settings'
import type { SettingsFormState } from './settings-form-model'

interface Props {
  settings: AdminAppSettings
  form: SettingsFormState
  patch: (value: Partial<SettingsFormState>) => void
}

export function PaymentSettings({ settings, form, patch }: Props) {
  return <>
    <section className="rounded-xl border border-border bg-background p-6 space-y-4">
      <div className="flex items-center gap-2"><QrCode className="size-5 text-bordo" />
        <h2 className="font-heading text-lg text-foreground">Sua chave Pix</h2></div>
      <p className="text-sm text-texto-suave">
        O pagamento dos seus pedidos cai <strong>direto na sua conta</strong>.
        O código &ldquo;copia e cola&rdquo; do checkout é gerado com esta chave.
      </p>
      {!form.pixKey.trim() && <div className="flex items-start gap-2 rounded-lg border border-dourado/50 bg-dourado/10 p-3 text-sm text-bordo">
        <AlertTriangle className="mt-0.5 size-4 shrink-0" />
        <span>Sem a chave Pix, seus pedidos <strong>não geram código de pagamento</strong> — você precisará combinar o pagamento com o cliente pelo WhatsApp.</span>
      </div>}
      <div className="grid gap-4 md:grid-cols-3">
        <div className="md:col-span-3"><Label htmlFor="pix-key">Chave Pix</Label>
          <p className="mb-2 text-xs text-texto-suave">CPF/CNPJ, e-mail, telefone ou chave aleatória.</p>
          <Input id="pix-key" placeholder="seu@email.com.br ou 12.345.678/0001-90" value={form.pixKey}
            onChange={(event) => patch({ pixKey: event.target.value })} maxLength={77} /></div>
        <div className="md:col-span-2"><Label htmlFor="pix-receiver">Nome do favorecido</Label>
          <p className="mb-2 text-xs text-texto-suave">Como aparece no app do banco do cliente (máx. 25 caracteres).</p>
          <Input id="pix-receiver" placeholder="Floricultura Jardim Secreto" value={form.pixReceiverName}
            onChange={(event) => patch({ pixReceiverName: event.target.value })} maxLength={25} /></div>
        <div><Label htmlFor="pix-city">Cidade</Label><p className="mb-2 text-xs text-texto-suave">Máx. 15 caracteres.</p>
          <Input id="pix-city" placeholder="SAO PAULO" value={form.pixCity}
            onChange={(event) => patch({ pixCity: event.target.value })} maxLength={15} /></div>
      </div>
    </section>

    <section className="rounded-xl border border-border bg-background p-6 space-y-4">
      <div className="flex items-center gap-2"><CreditCard className="size-5 text-bordo" />
        <h2 className="font-heading text-lg text-foreground">Confirmação automática (opcional)</h2></div>
      <div><Label htmlFor="payment-gateway">Gateway de pagamento</Label>
        <p className="mb-2 text-xs text-texto-suave"><strong>Nenhum</strong>: fluxo pelo WhatsApp (confirmação manual).{' '}
          <strong>Mercado Pago</strong>: Pix e cartão com confirmação automática via webhook.</p>
        <NativeSelect id="payment-gateway" value={form.paymentGateway}
          onChange={(event) => patch({ paymentGateway: event.target.value as SettingsFormState['paymentGateway'] })} className="max-w-xs">
          <option value="none">Nenhum (WhatsApp)</option><option value="mercadopago">Mercado Pago</option>
        </NativeSelect>
      </div>
      {form.paymentGateway === 'mercadopago' && <div className="rounded-lg border border-dourado/40 bg-dourado/5 p-4 space-y-3">
        <div className="flex items-center gap-2 text-sm font-medium text-bordo"><ShieldCheck className="size-4" />Access Token do Mercado Pago</div>
        <p className="text-xs text-texto-suave">Acesse: Mercado Pago → Desenvolvedores → Credenciais → Access Token de Produção.{' '}
          Configure o webhook: <code className="rounded bg-creme px-1">https://SEU_DOMINIO/api/payments/webhook</code></p>
        {settings.mercadoPagoAccessTokenConfigured && !form.removeMpToken &&
          <p className="text-xs font-medium text-foreground">Token armazenado com criptografia. Digite outro apenas para substituí-lo.</p>}
        <Input type="password" placeholder={settings.mercadoPagoAccessTokenConfigured && !form.removeMpToken
          ? 'Token salvo — digite para substituir' : 'APP_USR-...'} value={form.mpToken}
          onChange={(event) => patch({ mpToken: event.target.value, removeMpToken: false })} />
        {settings.mercadoPagoAccessTokenConfigured && <button type="button"
          className="text-xs font-medium text-destructive underline underline-offset-4"
          onClick={() => patch({ mpToken: '', removeMpToken: !form.removeMpToken })}>
          {form.removeMpToken ? 'Manter token salvo' : 'Remover token salvo'}
        </button>}
        {form.removeMpToken && <p className="text-xs text-destructive">O token será removido ao salvar.</p>}
        <label className="flex items-start gap-3 border-t border-dourado/30 pt-3 text-sm text-foreground">
          <input type="checkbox" checked={form.mpOfflineFallback}
            onChange={(event) => patch({ mpOfflineFallback: event.target.checked })} className="mt-0.5 size-4 accent-bordo" />
          <span><strong>Permitir Pix direto como contingência.</strong>{' '}Se o Mercado Pago falhar, o pedido usará a chave Pix da loja e exigirá confirmação manual. O cliente e o painel serão avisados.</span>
        </label>
        {form.mpOfflineFallback && !form.pixKey.trim() &&
          <p role="alert" className="text-xs text-destructive">Configure a chave Pix da loja para habilitar esta contingência.</p>}
      </div>}
    </section>
  </>
}
