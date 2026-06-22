'use server'

import { redirect } from 'next/navigation'
import { apiFetch, ApiError } from '@/lib/api/client'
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
