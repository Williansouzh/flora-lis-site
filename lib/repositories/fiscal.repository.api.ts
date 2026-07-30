import { apiFetch, type ApiV1RequestPath } from '@/lib/api/client'

export interface FiscalProfileView {
  id?: string
  enabled: boolean
  draftMode: boolean
  environment: 'homologacao' | 'producao'
  cnpj: string
  razaoSocial: string
  inscricaoEstadual: string
  regime: 'simples' | 'mei' | 'normal'
  cscId: string
  providerRef?: string
  docTypeDefault: 'nfce' | 'nfe'
  pdvFiscalDefault: boolean
  street: string
  number: string
  complement?: string
  neighborhood: string
  city: string
  state: string
  zipCode: string
  hasCertificate: boolean
  hasCertificatePassword: boolean
  hasCsc: boolean
}

export interface FiscalProfileResponse {
  profile: FiscalProfileView | null
  allowed: boolean
  readiness: string[]
}

export const fiscalRepository = {
  get: () => apiFetch<FiscalProfileResponse>('/fiscal/profile' as ApiV1RequestPath, { auth: 'admin' }),
  save: (body: Record<string, unknown>) =>
    apiFetch<FiscalProfileResponse>('/fiscal/profile' as ApiV1RequestPath, { method: 'PUT', body, auth: 'admin' }),
  retry: (id: string) =>
    apiFetch<{ queued: boolean }>(`/fiscal/orders/${id}/retry` as ApiV1RequestPath, { method: 'POST', auth: 'admin' }),
  cancel: (id: string, reason: string) =>
    apiFetch<{ cancelled: boolean }>(`/fiscal/orders/${id}/cancel` as ApiV1RequestPath, { method: 'POST', body: { reason }, auth: 'admin' }),
}
