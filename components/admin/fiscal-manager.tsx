'use client'

import { useState } from 'react'
import { AlertTriangle, CheckCircle2, LoaderCircle, LockKeyhole, Save } from 'lucide-react'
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
  if (!initial.allowed) return <div className="rounded-xl border border-dourado/40 bg-background p-8 text-center"><LockKeyhole className="mx-auto size-10 text-dourado" /><h2 className="mt-4 font-heading text-2xl text-bordo">Fiscal é exclusivo do plano Profissional</h2><p className="mt-2 text-texto-suave">Faça upgrade para configurar NFC-e, NF-e e documentos para a contabilidade.</p><a href="/admin/plano" className="mt-5 inline-flex rounded-lg bg-vinho px-5 py-3 font-semibold text-primary-foreground">Ver plano Profissional</a></div>
  async function save() {
    setSaving(true); setMessage(null)
    const response = await adminFetch('/api/admin/fiscal', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(form) })
    const body = await response.json().catch(() => null) as (FiscalProfileResponse & { error?: string }) | null
    if (!response.ok) setMessage(body?.error ?? 'Não foi possível salvar.')
    else { setReadiness(body?.readiness ?? []); setMessage('Configuração fiscal salva.') }
    setSaving(false)
  }
  const fields = [
    ['cnpj', 'CNPJ (somente números)'], ['razaoSocial', 'Razão social'],
    ['inscricaoEstadual', 'Inscrição estadual'], ['cscId', 'ID do CSC'],
    ['street', 'Logradouro'], ['number', 'Número'], ['complement', 'Complemento'],
    ['neighborhood', 'Bairro'], ['city', 'Cidade'], ['state', 'UF'], ['zipCode', 'CEP'],
  ] as const
  return <div className="space-y-6">
    <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900"><AlertTriangle className="mr-2 inline size-4" /><strong>Valide com seu contador.</strong> O sistema não define NCM, CFOP ou alíquotas automaticamente.</div>
    <section className="rounded-xl border border-border bg-background p-5">
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="text-sm font-semibold">Ambiente<select value={form.environment} onChange={(e) => set('environment', e.target.value)} className="mt-1 h-11 w-full rounded-md border bg-background px-3 font-normal"><option value="homologacao">Homologação</option><option value="producao">Produção</option></select></label>
        <label className="text-sm font-semibold">Regime<select value={form.regime} onChange={(e) => set('regime', e.target.value)} className="mt-1 h-11 w-full rounded-md border bg-background px-3 font-normal"><option value="simples">Simples Nacional</option><option value="mei">MEI</option><option value="normal">Regime normal</option></select></label>
        {fields.map(([key, label]) => <label key={key} className="text-sm font-semibold">{label}<input value={String(form[key] ?? '')} onChange={(e) => set(key, e.target.value)} className="mt-1 h-11 w-full rounded-md border bg-background px-3 font-normal" /></label>)}
      </div>
    </section>
    <section className="rounded-xl border border-border bg-background p-5"><h2 className="font-heading text-xl text-bordo">Credenciais protegidas</h2><p className="mb-4 text-xs text-texto-suave">Valores existentes nunca são exibidos. Envie novamente apenas para substituir.</p><div className="grid gap-4 sm:grid-cols-3"><label className="text-sm font-semibold">Certificado A1 (.pfx em base64)<textarea value={form.certificateA1} onChange={(e) => set('certificateA1', e.target.value)} placeholder={form.hasCertificate ? 'Certificado já cadastrado' : ''} className="mt-1 min-h-24 w-full rounded-md border p-2 font-normal" /></label><label className="text-sm font-semibold">Senha do certificado<input type="password" value={form.certificatePassword} onChange={(e) => set('certificatePassword', e.target.value)} placeholder={form.hasCertificatePassword ? 'Senha já cadastrada' : ''} className="mt-1 h-11 w-full rounded-md border px-3 font-normal" /></label><label className="text-sm font-semibold">CSC / Token<input type="password" value={form.csc} onChange={(e) => set('csc', e.target.value)} placeholder={form.hasCsc ? 'CSC já cadastrado' : ''} className="mt-1 h-11 w-full rounded-md border px-3 font-normal" /></label></div></section>
    <section className="rounded-xl border border-border bg-background p-5"><div className="flex flex-wrap gap-6"><label className="flex items-center gap-2"><input type="checkbox" checked={form.draftMode} onChange={(e) => set('draftMode', e.target.checked)} />Modo rascunho (não transmite)</label><label className="flex items-center gap-2"><input type="checkbox" checked={form.pdvFiscalDefault} onChange={(e) => set('pdvFiscalDefault', e.target.checked)} />Fiscal por padrão no PDV</label><label className="flex items-center gap-2 font-semibold"><input type="checkbox" checked={form.enabled} onChange={(e) => set('enabled', e.target.checked)} />Ativar emissão fiscal</label></div>{readiness.length ? <ul className="mt-4 list-disc pl-5 text-sm text-amber-800">{readiness.map((item) => <li key={item}>{item}</li>)}</ul> : <p className="mt-4 text-sm text-emerald-700"><CheckCircle2 className="mr-2 inline size-4" />Configuração pronta para o modo selecionado.</p>}</section>
    {message && <p className="text-sm font-semibold">{message}</p>}<button onClick={() => void save()} disabled={saving} className="inline-flex min-h-12 items-center gap-2 rounded-lg bg-vinho px-5 font-semibold text-primary-foreground disabled:opacity-50">{saving ? <LoaderCircle className="size-4 animate-spin" /> : <Save className="size-4" />}Salvar configuração fiscal</button>
  </div>
}
