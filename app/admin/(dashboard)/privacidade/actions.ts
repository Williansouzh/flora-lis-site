'use server'

import { apiFetch, ApiError } from '@/lib/api/client'
import { requireAdminSession } from '@/lib/services/auth.service'

export interface SubjectExport {
  generatedAt: string
  account: Record<string, unknown> | null
  orders: Array<Record<string, unknown>>
  eventRegistrations: Array<Record<string, unknown>>
}

export interface SubjectExportState {
  error?: string
  data?: SubjectExport
}

export interface SubjectEraseState {
  error?: string
  result?: {
    ordersAnonymized: number
    registrationsDeleted: number
    accountDeleted: boolean
  }
}

/** Normaliza o contato informado no formulário do painel. */
function readContact(formData: FormData): {
  email?: string
  phone?: string
} | null {
  const email = String(formData.get('email') ?? '').trim() || undefined
  const phone = String(formData.get('phone') ?? '').trim() || undefined
  if (!email && !phone) return null
  return { email, phone }
}

/** Exportação de dados de um titular por e-mail/telefone (master). */
export async function exportSubjectAction(
  _prev: SubjectExportState,
  formData: FormData,
): Promise<SubjectExportState> {
  if (!(await requireAdminSession())) {
    return { error: 'Sessão expirada. Entre novamente.' }
  }
  const contact = readContact(formData)
  if (!contact) {
    return { error: 'Informe o e-mail e/ou o telefone do titular.' }
  }

  try {
    const data = await apiFetch<SubjectExport>('/privacy/subjects/export', {
      method: 'POST',
      auth: 'admin',
      body: contact,
    })
    return { data }
  } catch (err) {
    if (err instanceof ApiError && err.status === 403) {
      return { error: 'Apenas o proprietário da loja pode exportar dados.' }
    }
    return { error: 'Não foi possível exportar os dados do titular.' }
  }
}

/** Anonimização/exclusão dos dados de um titular por e-mail/telefone (master). */
export async function eraseSubjectAction(
  _prev: SubjectEraseState,
  formData: FormData,
): Promise<SubjectEraseState> {
  if (!(await requireAdminSession())) {
    return { error: 'Sessão expirada. Entre novamente.' }
  }
  const contact = readContact(formData)
  if (!contact) {
    return { error: 'Informe o e-mail e/ou o telefone do titular.' }
  }

  try {
    const result = await apiFetch<SubjectEraseState['result']>(
      '/privacy/subjects/erase',
      { method: 'POST', auth: 'admin', body: contact },
    )
    return { result }
  } catch (err) {
    if (err instanceof ApiError) {
      if (err.status === 403) {
        return { error: 'Apenas o proprietário da loja pode excluir dados.' }
      }
      if (err.status === 409) {
        return {
          error:
            err.message ||
            'O titular tem pedidos em andamento. Conclua ou cancele antes de excluir.',
        }
      }
    }
    return { error: 'Não foi possível excluir os dados do titular.' }
  }
}
