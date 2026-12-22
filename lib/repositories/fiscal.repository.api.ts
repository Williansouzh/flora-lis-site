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
  nfceSeries: number
  /** 0 = não informado: o provedor numera sozinho. */
  nfceNextNumber: number
  nfeSeries: number
  nfeNextNumber: number
}

export interface FiscalProfileResponse {
  profile: FiscalProfileView | null
  allowed: boolean
  readiness: string[]
}

export interface FiscalFile {
  fileName: string
  mime: string
  contentBase64: string
}

/** A API só responde JSON; aqui o conteúdo volta a ser um arquivo para o navegador. */
export function fiscalFileResponse(file: FiscalFile, disposition: 'attachment' | 'inline' = 'attachment'): Response {
  return new Response(Buffer.from(file.contentBase64, 'base64'), {
    headers: {
      'Content-Type': file.mime,
      'Content-Disposition': `${disposition}; filename="${file.fileName}"`,
      'Cache-Control': 'no-store',
    },
  })
}

export const fiscalRepository = {
  xml: (id: string) =>
    apiFetch<FiscalFile>(`/fiscal/orders/${id}/xml` as ApiV1RequestPath, { auth: 'admin' }),
  danfe: (id: string) =>
    apiFetch<FiscalFile>(`/fiscal/orders/${id}/danfe` as ApiV1RequestPath, { auth: 'admin', timeoutMs: 30_000 }),
  exportXml: (month: string) =>
    apiFetch<FiscalFile>('/fiscal/xml' as ApiV1RequestPath, { query: { month }, auth: 'admin', timeoutMs: 30_000 }),
  get: () => apiFetch<FiscalProfileResponse>('/fiscal/profile' as ApiV1RequestPath, { auth: 'admin' }),
  save: (body: Record<string, unknown>) =>
    apiFetch<FiscalProfileResponse>('/fiscal/profile' as ApiV1RequestPath, { method: 'PUT', body, auth: 'admin' }),
  retry: (id: string) =>
    apiFetch<{ queued: boolean }>(`/fiscal/orders/${id}/retry` as ApiV1RequestPath, { method: 'POST', auth: 'admin' }),
  cancel: (id: string, reason: string) =>
    apiFetch<{ cancelled: boolean }>(`/fiscal/orders/${id}/cancel` as ApiV1RequestPath, { method: 'POST', body: { reason }, auth: 'admin' }),
}
