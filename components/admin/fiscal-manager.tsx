'use client'

import { useState } from 'react'
import { AlertTriangle, CheckCircle2, LoaderCircle, LockKeyhole, Save } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { NativeSelect } from '@/components/ui/select'
import { FormField } from '@/components/ui/form-field'
import { FormSection, FormGrid, FormGridItem } from '@/components/ui/form-section'
import { InputCEP } from '@/components/ui/input-cep'
import { ToggleField } from '@/components/ui/toggle-field'
import { adminFetch } from '@/lib/api/admin-fetch'
import type { FiscalProfileResponse, FiscalProfileView } from '@/lib/repositories/fiscal.repository.api'

const EMPTY: FiscalProfileView = {
  enabled: false, draftMode: true, environment: 'homologacao', cnpj: '',
  razaoSocial: '', inscricaoEstadual: '', regime: 'simples', cscId: '',
  docTypeDefault: 'nfce', pdvFiscalDefault: false, street: '', number: '',
  neighborhood: '', city: '', state: '', zipCode: '',
  hasCertificate: false, hasCertificatePassword: false, hasCsc: false,
}

export function FiscalManager({ initial }: { initial: FiscalProfileResponse }) {
  const [form, setForm] = useState({ ...(initial.profile ?? EMPTY), certificateA1: '', certificatePassword: '', csc: '' })
  const [readiness, setReadiness] = useState(initial.readiness)
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState<string | null>(null)
  const set = (key: string, value: string | boolean) => setForm((old) => ({ ...old, [key]: value }))

  if (!initial.allowed) {
    return (
      <div className="rounded-xl border border-dourado/40 bg-background p-8 text-center">
        <LockKeyhole className="mx-auto size-10 text-dourado" />
        <h2 className="mt-4 font-heading text-2xl text-bordo">Fiscal é exclusivo do plano Profissional</h2>
        <p className="mt-2 text-texto-suave">Faça upgrade para configurar NFC-e, NF-e e documentos para a contabilidade.</p>
        <a href="/admin/plano" className="mt-5 inline-flex rounded-lg bg-vinho px-5 py-3 font-semibold text-primary-foreground">Ver plano Profissional</a>
      </div>
    )
  }

  async function save() {
    setSaving(true)
    setMessage(null)
    const response = await adminFetch('/api/admin/fiscal', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(form) })
    const body = await response.json().catch(() => null) as (FiscalProfileResponse & { error?: string }) | null
    if (!response.ok) setMessage(body?.error ?? 'Não foi possível salvar.')
    else { setReadiness(body?.readiness ?? []); setMessage('Configuração fiscal salva.') }
    setSaving(false)
  }

  const textFields = [
    ['cnpj', 'CNPJ (somente números)'], ['razaoSocial', 'Razão social'],
    ['inscricaoEstadual', 'Inscrição estadual'], ['cscId', 'ID do CSC'],
  ] as const

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
        <AlertTriangle className="mr-2 inline size-4" />
        <strong>Valide com seu contador.</strong> O sistema não define NCM, CFOP ou alíquotas automaticamente.
      </div>

      <FormSection title="Dados fiscais" description="Ambiente de emissão e identificação da loja perante a Receita.">
        <FormGrid>
          <FormGridItem span={6}>
            <FormField id="environment" label="Ambiente" required>
              <NativeSelect value={form.environment} onChange={(e) => set('environment', e.target.value)}>
                <option value="homologacao">Homologação</option>
                <option value="producao">Produção</option>
              </NativeSelect>
            </FormField>
          </FormGridItem>
          <FormGridItem span={6}>
            <FormField id="regime" label="Regime" required>
              <NativeSelect value={form.regime} onChange={(e) => set('regime', e.target.value)}>
                <option value="simples">Simples Nacional</option>
                <option value="mei">MEI</option>
                <option value="normal">Regime normal</option>
              </NativeSelect>
            </FormField>
          </FormGridItem>
          {textFields.map(([key, label]) => (
            <FormGridItem key={key} span={6}>
              <FormField id={key} label={label}>
                <Input value={form[key]} onChange={(e) => set(key, e.target.value)} />
              </FormField>
            </FormGridItem>
          ))}
        </FormGrid>
      </FormSection>

      <FormSection title="Endereço fiscal" description="O CEP preenche rua, bairro, cidade e UF automaticamente.">
        <FormGrid>
          <FormGridItem span={4}>
            <FormField id="zipCode" label="CEP">
              <InputCEP
                value={form.zipCode}
                onChange={(value) => set('zipCode', value)}
                onResolved={(address) => {
                  set('street', address.street)
                  set('neighborhood', address.neighborhood)
                  set('city', address.city)
                  set('state', address.state)
                }}
              />
            </FormField>
          </FormGridItem>
          <FormGridItem span={6}>
            <FormField id="street" label="Logradouro">
              <Input value={form.street} onChange={(e) => set('street', e.target.value)} />
            </FormField>
          </FormGridItem>
          <FormGridItem span={2}>
            <FormField id="number" label="Número">
              <Input value={form.number} onChange={(e) => set('number', e.target.value)} />
            </FormField>
          </FormGridItem>
          <FormGridItem span={4}>
            <FormField id="complement" label="Complemento" helper="Opcional.">
              <Input value={form.complement ?? ''} onChange={(e) => set('complement', e.target.value)} />
            </FormField>
          </FormGridItem>
          <FormGridItem span={4}>
            <FormField id="neighborhood" label="Bairro">
              <Input value={form.neighborhood} onChange={(e) => set('neighborhood', e.target.value)} />
            </FormField>
          </FormGridItem>
          <FormGridItem span={4}>
            <FormField id="city" label="Cidade">
              <Input value={form.city} onChange={(e) => set('city', e.target.value)} />
            </FormField>
          </FormGridItem>
          <FormGridItem span={4}>
            <FormField id="state" label="UF">
              <Input value={form.state} onChange={(e) => set('state', e.target.value.toUpperCase())} maxLength={2} />
            </FormField>
          </FormGridItem>
        </FormGrid>
      </FormSection>

      <FormSection title="Credenciais protegidas" description="Valores existentes nunca são exibidos. Envie novamente apenas para substituir.">
        <FormGrid>
          <FormGridItem span={12}>
            <FormField id="certificateA1" label="Certificado A1 (.pfx em base64)">
              <Textarea
                value={form.certificateA1}
                onChange={(e) => set('certificateA1', e.target.value)}
                placeholder={form.hasCertificate ? 'Certificado já cadastrado' : ''}
                className="min-h-24"
              />
            </FormField>
          </FormGridItem>
          <FormGridItem span={6}>
            <FormField id="certificatePassword" label="Senha do certificado">
              <Input
                type="password"
                value={form.certificatePassword}
                onChange={(e) => set('certificatePassword', e.target.value)}
                placeholder={form.hasCertificatePassword ? 'Senha já cadastrada' : ''}
              />
            </FormField>
          </FormGridItem>
          <FormGridItem span={6}>
            <FormField id="csc" label="CSC / Token">
              <Input
                type="password"
                value={form.csc}
                onChange={(e) => set('csc', e.target.value)}
                placeholder={form.hasCsc ? 'CSC já cadastrado' : ''}
              />
            </FormField>
          </FormGridItem>
        </FormGrid>
      </FormSection>

      <FormSection title="Modo de operação">
        <div className="grid gap-3 sm:grid-cols-3">
          <ToggleField
            id="draftMode"
            label="Modo rascunho"
            description="Não transmite à Receita."
            checked={form.draftMode}
            onCheckedChange={(checked) => set('draftMode', checked)}
          />
          <ToggleField
            id="pdvFiscalDefault"
            label="Fiscal por padrão no PDV"
            description="Toda venda de balcão já nasce marcada para nota."
            checked={form.pdvFiscalDefault}
            onCheckedChange={(checked) => set('pdvFiscalDefault', checked)}
          />
          <ToggleField
            id="enabled"
            label="Ativar emissão fiscal"
            description="Liga a emissão de verdade."
            checked={form.enabled}
            onCheckedChange={(checked) => set('enabled', checked)}
          />
        </div>
        {readiness.length ? (
          <ul className="mt-4 list-disc pl-5 text-sm text-amber-800">
            {readiness.map((item) => <li key={item}>{item}</li>)}
          </ul>
        ) : (
          <p className="mt-4 text-sm text-emerald-700">
            <CheckCircle2 className="mr-2 inline size-4" />
            Configuração pronta para o modo selecionado.
          </p>
        )}
      </FormSection>

      {message && <p className="text-sm font-semibold">{message}</p>}
      <Button onClick={() => void save()} disabled={saving}>
        {saving ? <LoaderCircle className="size-4 animate-spin" /> : <Save className="size-4" />}
        Salvar configuração fiscal
      </Button>
    </div>
  )
}
