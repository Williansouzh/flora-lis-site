'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { apiFetch, ApiError } from '@/lib/api/client'
import { loyaltyRepository } from '@/lib/repositories'
import { loginSchema, customerRegisterSchema } from '@/lib/validations/auth'
import {
  destroyCustomerSession,
  setCustomerSession,
} from '@/lib/services/customer-session'

export interface AuthFormState {
  error?: string
}

interface AuthResponse {
  accessToken: string
}

/** Login do cliente (login opcional para acompanhar pedidos). */
export async function customerLoginAction(
  _prev: AuthFormState,
  formData: FormData,
): Promise<AuthFormState> {
  const parsed = loginSchema.safeParse({
    email: formData.get('email'),
    password: formData.get('password'),
  })
  if (!parsed.success) {
    return { error: 'Preencha e-mail e senha válidos.' }
  }

  try {
    const { accessToken } = await apiFetch<AuthResponse>('/auth/login', {
      method: 'POST',
      body: parsed.data,
    })
    await setCustomerSession(accessToken)
  } catch (err) {
    if (err instanceof ApiError && err.status === 401) {
      return { error: 'E-mail ou senha incorretos.' }
    }
    return { error: 'Não foi possível entrar. Tente novamente.' }
  }

  redirect('/conta')
}

/** Cadastro do cliente; já entra autenticado. */
export async function customerRegisterAction(
  _prev: AuthFormState,
  formData: FormData,
): Promise<AuthFormState> {
  const parsed = customerRegisterSchema.safeParse({
    name: formData.get('name'),
    email: formData.get('email'),
    password: formData.get('password'),
    phone: formData.get('phone'),
  })
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? 'Dados inválidos.' }
  }

  try {
    const { accessToken } = await apiFetch<AuthResponse>('/auth/register', {
      method: 'POST',
      body: {
        name: parsed.data.name,
        email: parsed.data.email,
        password: parsed.data.password,
        phone: parsed.data.phone || undefined,
      },
    })
    await setCustomerSession(accessToken)
  } catch (err) {
    if (err instanceof ApiError && err.status === 409) {
      return { error: 'Já existe uma conta com este e-mail.' }
    }
    return { error: 'Não foi possível criar a conta. Tente novamente.' }
  }

  redirect('/conta')
}

export async function customerLogoutAction(): Promise<void> {
  await destroyCustomerSession()
  redirect('/conta')
}

/** Estrutura devolvida pela exportação LGPD (opaca para a UI). */
export interface SubjectExport {
  generatedAt: string
  account: Record<string, unknown> | null
  orders: Array<Record<string, unknown>>
  eventRegistrations: Array<Record<string, unknown>>
}

export interface ExportState {
  error?: string
  data?: SubjectExport
}

/**
 * Exportação de dados do titular (LGPD). Devolve o JSON para o cliente montar
 * o download — a rota da API exige a sessão do cliente, encaminhada aqui no
 * servidor.
 */
export async function exportMyDataAction(): Promise<ExportState> {
  try {
    const data = await apiFetch<SubjectExport>('/privacy/me/export', {
      auth: 'customer',
    })
    return { data }
  } catch (err) {
    if (err instanceof ApiError && err.status === 401) {
      return { error: 'Sua sessão expirou. Entre novamente para exportar.' }
    }
    return { error: 'Não foi possível exportar seus dados. Tente novamente.' }
  }
}

export interface EraseState {
  error?: string
}

/**
 * Exclusão da conta do titular (LGPD). Confirma a senha, anonimiza os pedidos
 * na API, encerra a sessão e volta para a tela de login.
 */
export async function eraseMyAccountAction(
  _prev: EraseState,
  formData: FormData,
): Promise<EraseState> {
  const password = String(formData.get('password') ?? '')
  if (!password) {
    return { error: 'Informe sua senha para confirmar a exclusão.' }
  }

  try {
    await apiFetch('/privacy/me/erase', {
      method: 'POST',
      auth: 'customer',
      body: { password },
    })
  } catch (err) {
    if (err instanceof ApiError) {
      if (err.status === 401) {
        return { error: 'Senha incorreta.' }
      }
      if (err.status === 409) {
        return {
          error:
            err.message ||
            'Você tem pedidos em andamento. Conclua ou aguarde a entrega antes de excluir seus dados.',
        }
      }
    }
    return { error: 'Não foi possível excluir sua conta. Tente novamente.' }
  }

  await destroyCustomerSession()
  redirect('/conta?excluida=1')
}

/**
 * Adesão ao programa de fidelidade.
 *
 * Precisa ser um ato explícito do titular: o programa passa a registrar
 * histórico de compra e de OCASIÃO, que sob a LGPD é dado pessoal — e no caso
 * de luto, sensível. Sem este clique, a conta existe mas não acumula nada.
 */
export async function loyaltyOptInAction(): Promise<void> {
  await loyaltyRepository.optIn()
  revalidatePath('/conta')
}

/** Saída do programa: para de acumular e zera o saldo. */
export async function loyaltyOptOutAction(): Promise<void> {
  await loyaltyRepository.optOut()
  revalidatePath('/conta')
}
