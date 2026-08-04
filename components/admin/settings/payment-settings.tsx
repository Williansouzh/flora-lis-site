import { AlertTriangle, CreditCard, QrCode, ShieldCheck } from 'lucide-react'
import { Input } from '@/components/ui/input'
import { NativeSelect } from '@/components/ui/select'
import { FormField } from '@/components/ui/form-field'
import { FormSection, FormGrid, FormGridItem } from '@/components/ui/form-section'
import { ToggleField } from '@/components/ui/toggle-field'
import type { AdminAppSettings } from '@/types/settings'
import type { SettingsFormState } from './settings-form-model'

interface Props {
  settings: AdminAppSettings
  form: SettingsFormState
  patch: (value: Partial<SettingsFormState>) => void
}

export function PaymentSettings({ settings, form, patch }: Props) {
  return <>
    <FormSection title="Sua chave Pix" description="O pagamento dos seus pedidos cai direto na sua conta. O código &ldquo;copia e cola&rdquo; do checkout é gerado com esta chave.">
      <div className="mb-4 flex items-center gap-2 text-bordo"><QrCode className="size-5" /></div>
      {!form.pixKey.trim() && (
        <div className="mb-4 flex items-start gap-2 rounded-lg border border-dourado/50 bg-dourado/10 p-3 text-sm text-bordo">
          <AlertTriangle className="mt-0.5 size-4 shrink-0" />
          <span>Sem a chave Pix, seus pedidos <strong>não geram código de pagamento</strong> — você precisará combinar o pagamento com o cliente pelo WhatsApp.</span>
        </div>
      )}
      <FormGrid>
        <FormGridItem span={12}>
          <FormField id="pix-key" label="Chave Pix" required helper="CPF/CNPJ, e-mail, telefone ou chave aleatória.">
            <Input placeholder="seu@email.com.br ou 12.345.678/0001-90" value={form.pixKey}
              onChange={(event) => patch({ pixKey: event.target.value })} maxLength={77} />
          </FormField>
        </FormGridItem>
        <FormGridItem span={8}>
          <FormField id="pix-receiver" label="Nome do favorecido" helper="Como aparece no app do banco do cliente (máx. 25 caracteres).">
            <Input placeholder="Floricultura Jardim Secreto" value={form.pixReceiverName}
              onChange={(event) => patch({ pixReceiverName: event.target.value })} maxLength={25} />
          </FormField>
        </FormGridItem>
        <FormGridItem span={4}>
          <FormField id="pix-city" label="Cidade" helper="Máx. 15 caracteres.">
            <Input placeholder="SAO PAULO" value={form.pixCity}
              onChange={(event) => patch({ pixCity: event.target.value })} maxLength={15} />
          </FormField>
        </FormGridItem>
      </FormGrid>
    </FormSection>

    <FormSection title="Confirmação automática (opcional)">
      <div className="mb-4 flex items-center gap-2 text-bordo"><CreditCard className="size-5" /></div>
      <FormField id="payment-gateway" label="Gateway de pagamento" helper="Nenhum: fluxo pelo WhatsApp (confirmação manual). Mercado Pago: Pix e cartão com confirmação automática via webhook." className="max-w-xs">
        <NativeSelect value={form.paymentGateway}
          onChange={(event) => patch({ paymentGateway: event.target.value as SettingsFormState['paymentGateway'] })}>
          <option value="none">Nenhum (WhatsApp)</option><option value="mercadopago">Mercado Pago</option>
        </NativeSelect>
      </FormField>
      {form.paymentGateway === 'mercadopago' && <div className="mt-4 rounded-lg border border-dourado/40 bg-dourado/5 p-4 space-y-3">
        <div className="flex items-center gap-2 text-sm font-medium text-bordo"><ShieldCheck className="size-4" />Access Token do Mercado Pago</div>
        <p className="text-xs text-texto-suave">Acesse: Mercado Pago → Desenvolvedores → Credenciais → Access Token de Produção.{' '}
          Configure o webhook: <code className="rounded bg-creme px-1">https://SEU_DOMINIO/api/payments/webhook</code></p>
        {settings.mercadoPagoAccessTokenConfigured && !form.removeMpToken &&
          <p className="text-xs font-medium text-foreground">Token armazenado com criptografia. Digite outro apenas para substituí-lo.</p>}
        <Input
          aria-label="Access Token do Mercado Pago"
          type="password"
          placeholder={settings.mercadoPagoAccessTokenConfigured && !form.removeMpToken
            ? 'Token salvo — digite para substituir' : 'APP_USR-...'}
          value={form.mpToken}
          onChange={(event) => patch({ mpToken: event.target.value, removeMpToken: false })}
        />
        {settings.mercadoPagoAccessTokenConfigured && <button type="button"
          className="text-xs font-medium text-destructive underline underline-offset-4"
          onClick={() => patch({ mpToken: '', removeMpToken: !form.removeMpToken })}>
          {form.removeMpToken ? 'Manter token salvo' : 'Remover token salvo'}
        </button>}
        {form.removeMpToken && <p className="text-xs text-destructive">O token será removido ao salvar.</p>}
        <ToggleField
          id="mp-offline-fallback"
          label="Permitir Pix direto como contingência"
          description="Se o Mercado Pago falhar, o pedido usará a chave Pix da loja e exigirá confirmação manual. O cliente e o painel serão avisados."
          checked={form.mpOfflineFallback}
          onCheckedChange={(checked) => patch({ mpOfflineFallback: checked })}
        />
        {form.mpOfflineFallback && !form.pixKey.trim() &&
          <p role="alert" className="text-xs text-destructive">Configure a chave Pix da loja para habilitar esta contingência.</p>}
      </div>}
    </FormSection>
  </>
}
