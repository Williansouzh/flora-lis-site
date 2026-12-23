'use client'

import { useState } from 'react'
import { AlertTriangle, CheckCircle2, LoaderCircle, LockKeyhole, Save } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { NativeSelect } from '@/components/ui/select'
import { FormField } from '@/components/ui/form-field'
import { FormSection, FormGrid, FormGridItem } from '@/components/ui/form-section'
import { InputCEP } from '@/components/ui/input-cep'
import { ToggleField } from '@/components/ui/toggle-field'
import { adminFetch } from '@/lib/api/admin-fetch'
import type { FiscalProfileResponse, FiscalProfileView } from '@/lib/repositories/fiscal.repository.api'
import { useTranslations } from 'next-intl'

const EMPTY: FiscalProfileView = {
  enabled: false, draftMode: true, environment: 'homologacao', cnpj: '',
  razaoSocial: '', inscricaoEstadual: '', regime: 'simples', cscId: '',
  docTypeDefault: 'nfce', pdvFiscalDefault: false, street: '', number: '',
  neighborhood: '', city: '', state: '', zipCode: '',
  hasCertificate: false, hasCertificatePassword: false, hasCsc: false,
  nfceSeries: 1, nfceNextNumber: 0, nfeSeries: 1, nfeNextNumber: 0,
}

/** Teto do provedor fiscal; um A1 comum tem menos de 10 KB. */
const MAX_CERTIFICATE_BYTES = 64 * 1024

/** A API só aceita números no CNPJ e no CEP; a tela aceita com pontuação. */
const digits = (value: string) => value.replace(/\D/g, '')

async function toBase64(file: File): Promise<string> {
  const bytes = new Uint8Array(await file.arrayBuffer())
  return btoa(Array.from(bytes, (byte) => String.fromCharCode(byte)).join(''))
}

export function FiscalManager({ initial }: { initial: FiscalProfileResponse }) {
  const t = useTranslations('admin.fiscal')
  const [form, setForm] = useState({ ...EMPTY, ...initial.profile, certificateA1: '', certificatePassword: '', csc: '' })
  const [readiness, setReadiness] = useState(initial.readiness)
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState<string | null>(null)
  const [certificateError, setCertificateError] = useState(false)
  const set = (key: string, value: string | boolean | number) => setForm((old) => ({ ...old, [key]: value }))

  if (!initial.allowed) {
    return (
      <div className="rounded-xl border border-dourado/40 bg-background p-8 text-center">
        <LockKeyhole className="mx-auto size-10 text-dourado" />
        <h2 className="mt-4 font-heading text-2xl text-bordo">{t('upsell.title')}</h2>
        <p className="mt-2 text-texto-suave">{t('upsell.description')}</p>
        <a href="/admin/plano" className="mt-5 inline-flex rounded-lg bg-vinho px-5 py-3 font-semibold text-primary-foreground">{t('upsell.action')}</a>
      </div>
    )
  }

  /** O arquivo vai em base64 no mesmo campo de sempre; a API o cifra e nunca o devolve. */
  async function pickCertificate(file: File | undefined) {
    const valid = !file || (/\.(pfx|p12)$/i.test(file.name) && file.size > 0 && file.size <= MAX_CERTIFICATE_BYTES)
    setCertificateError(!valid)
    set('certificateA1', file && valid ? await toBase64(file) : '')
  }

  async function save() {
    setSaving(true)
    setMessage(null)
    const response = await adminFetch('/api/admin/fiscal', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...form, cnpj: digits(form.cnpj), zipCode: digits(form.zipCode) }) })
    const body = await response.json().catch(() => null) as (FiscalProfileResponse & { error?: string }) | null
    if (!response.ok) setMessage(body?.error ?? t('saveFailed'))
    else { setReadiness(body?.readiness ?? []); setMessage(t('saved')) }
    setSaving(false)
  }

  /*
   * Campo do formulário → chave do catálogo. Os dois nomes NÃO coincidem: o
   * campo carrega o nome que a API fiscal usa (`cnpj`, `razaoSocial`), e o
   * catálogo nomeia o conceito (`taxId`, `legalName`) porque a mesma tela vai
   * existir em inglês e "razaoSocial" não é rótulo de nada lá. Derivar a chave
   * do nome do campo — que era o que estava aqui — pedia `data.cnpj`, que não
   * existe, e o next-intl devolvia a chave crua como rótulo do campo.
   */
  const textFields = [
    ['cnpj', 'taxId'],
    ['razaoSocial', 'legalName'],
    ['inscricaoEstadual', 'stateRegistration'],
    ['cscId', 'cscId'],
  ] as const

  const numberingFields = [
    ['nfceSeries', 'nfceSeries', 889],
    ['nfceNextNumber', 'nfceNext', 999_999_999],
    ['nfeSeries', 'nfeSeries', 889],
    ['nfeNextNumber', 'nfeNext', 999_999_999],
  ] as const

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
        <AlertTriangle className="mr-2 inline size-4" />
        <strong>{t('notice.accountant')}</strong>{' '}{t('notice.noAutoRules')}</div>

      <FormSection title={t('data.title')} description={t('data.description')}>
        <FormGrid>
          <FormGridItem span={6}>
            <FormField id="environment" label={t('data.environment')} required>
              <NativeSelect value={form.environment} onChange={(e) => set('environment', e.target.value)}>
                <option value="homologacao">{t('data.homologation')}</option>
                <option value="producao">{t('data.production')}</option>
              </NativeSelect>
            </FormField>
          </FormGridItem>
          <FormGridItem span={6}>
            <FormField id="regime" label={t('data.regime')} required>
              <NativeSelect value={form.regime} onChange={(e) => set('regime', e.target.value)}>
                <option value="simples">{t('data.simples')}</option>
                <option value="mei">{t('data.mei')}</option>
                <option value="normal">{t('data.normal')}</option>
              </NativeSelect>
            </FormField>
          </FormGridItem>
          {textFields.map(([key, label]) => (
            <FormGridItem key={key} span={6}>
              <FormField id={key} label={t(`data.${label}`)}>
                <Input value={form[key]} onChange={(e) => set(key, e.target.value)} />
              </FormField>
            </FormGridItem>
          ))}
        </FormGrid>
      </FormSection>

      <FormSection title={t('address.title')} description={t('address.description')}>
        <FormGrid>
          <FormGridItem span={4}>
            <FormField id="zipCode" label={t('address.zipCode')}>
              <InputCEP
                value={form.zipCode}
                onChange={(value) => set('zipCode', value)}
                onResolved={(address) => {
                  if (address.street) set('street', address.street)
                  if (address.neighborhood) set('neighborhood', address.neighborhood)
                  set('city', address.city)
                  set('state', address.state)
                }}
              />
            </FormField>
          </FormGridItem>
          <FormGridItem span={6}>
            <FormField id="street" label={t('address.street')}>
              <Input value={form.street} onChange={(e) => set('street', e.target.value)} />
            </FormField>
          </FormGridItem>
          <FormGridItem span={2}>
            <FormField id="number" label={t('address.number')}>
              <Input value={form.number} onChange={(e) => set('number', e.target.value)} />
            </FormField>
          </FormGridItem>
          <FormGridItem span={4}>
            <FormField id="complement" label={t('address.complement')} helper={t('address.complementHelper')}>
              <Input value={form.complement ?? ''} onChange={(e) => set('complement', e.target.value)} />
            </FormField>
          </FormGridItem>
          <FormGridItem span={4}>
            <FormField id="neighborhood" label={t('address.district')}>
              <Input value={form.neighborhood} onChange={(e) => set('neighborhood', e.target.value)} />
            </FormField>
          </FormGridItem>
          <FormGridItem span={4}>
            <FormField id="city" label={t('address.city')}>
              <Input value={form.city} onChange={(e) => set('city', e.target.value)} />
            </FormField>
          </FormGridItem>
          <FormGridItem span={4}>
            <FormField id="state" label={t('address.state')}>
              <Input value={form.state} onChange={(e) => set('state', e.target.value.toUpperCase())} maxLength={2} />
            </FormField>
          </FormGridItem>
        </FormGrid>
      </FormSection>

      <FormSection title={t('credentials.title')} description={t('credentials.description')}>
        <FormGrid>
          <FormGridItem span={12}>
            <FormField
              id="certificateA1"
              label={t('credentials.certificate')}
              helper={form.hasCertificate ? t('credentials.certificateStored') : t('credentials.certificateHelper')}
              error={certificateError ? t('credentials.certificateInvalid') : undefined}
            >
              <Input type="file" accept=".pfx,.p12" onChange={(e) => void pickCertificate(e.target.files?.[0])} />
            </FormField>
          </FormGridItem>
          <FormGridItem span={6}>
            <FormField id="certificatePassword" label={t('credentials.password')}>
              <Input
                type="password"
                value={form.certificatePassword}
                onChange={(e) => set('certificatePassword', e.target.value)}
                placeholder={form.hasCertificatePassword ? t('credentials.passwordStored') : ''}
              />
            </FormField>
          </FormGridItem>
          <FormGridItem span={6}>
            <FormField id="csc" label={t('credentials.csc')}>
              <Input
                type="password"
                value={form.csc}
                onChange={(e) => set('csc', e.target.value)}
                placeholder={form.hasCsc ? t('credentials.cscStored') : ''}
              />
            </FormField>
          </FormGridItem>
        </FormGrid>
      </FormSection>

      <FormSection title={t('numbering.title')} description={t('numbering.description')}>
        <FormGrid>
          {numberingFields.map(([key, label, max]) => {
            const optional = key.endsWith('NextNumber')
            return (
              <FormGridItem key={key} span={6}>
                <FormField id={key} label={t(`numbering.${label}`)} helper={optional ? t('numbering.nextHelper') : undefined}>
                  <Input
                    inputMode="numeric"
                    value={optional && form[key] === 0 ? '' : String(form[key])}
                    onChange={(e) => set(key, Math.min(Number(e.target.value.replace(/\D/g, '')), max))}
                  />
                </FormField>
              </FormGridItem>
            )
          })}
        </FormGrid>
      </FormSection>

      <FormSection title={t('mode.title')}>
        <div className="grid gap-3 sm:grid-cols-3">
          <ToggleField
            id="draftMode"
            label={t('mode.draft')}
            description={t('mode.draftHelper')}
            checked={form.draftMode}
            onCheckedChange={(checked) => set('draftMode', checked)}
          />
          <ToggleField
            id="pdvFiscalDefault"
            label={t('mode.defaultInPos')}
            description={t('mode.defaultInPosHelper')}
            checked={form.pdvFiscalDefault}
            onCheckedChange={(checked) => set('pdvFiscalDefault', checked)}
          />
          <ToggleField
            id="enabled"
            label={t('mode.enable')}
            description={t('mode.enableHelper')}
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
            <CheckCircle2 className="mr-2 inline size-4" />{t('mode.ready')}</p>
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
