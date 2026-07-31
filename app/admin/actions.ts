'use server'

import { redirect } from 'next/navigation'
import { loginSchema } from '@/lib/validations/auth'
import { loginAdmin, verifyAdminOtp, destroySession } from '@/lib/services/auth.service'

export interface LoginState {
  error?: string
  /** Set when the API requires 2FA — the form switches to OTP step. */
  pendingToken?: string
}

/** Server Action de login. Valida credenciais e cria a sessão. */
export async function loginAction(
  _prev: LoginState,
  formData: FormData,
): Promise<LoginState> {
  const parsed = loginSchema.safeParse({
    email: formData.get('email'),
    password: formData.get('password'),
  })

  if (!parsed.success) {
    return { error: 'Preencha e-mail e senha válidos.' }
  }

  const result = await loginAdmin(parsed.data.email, parsed.data.password)

  if (result.status === 'invalid_credentials') {
    return { error: 'E-mail ou senha incorretos.' }
  }

  if (result.status === 'store_unavailable') {
    redirect('/admin/loja-suspensa')
  }

  if (result.status === 'two_factor_required') {
    return { pendingToken: result.pendingToken }
  }

  redirect(result.role === 'superadmin' ? '/admin/plataforma' : '/admin/dashboard')
}

export interface OtpState {
  error?: string
  pendingToken: string
}

/** Server Action para verificar o código OTP da 2ª etapa de login. */
export async function verifyOtpAction(
  prev: OtpState,
  formData: FormData,
): Promise<OtpState> {
  const code = String(formData.get('code') ?? '').replace(/\D/g, '')
  if (code.length !== 6) {
    return { ...prev, error: 'Digite o código de 6 dígitos.' }
  }

  const result = await verifyAdminOtp(prev.pendingToken, code)
  if (result.status === 'invalid') {
    return { ...prev, error: 'Código inválido ou expirado.' }
  }

  redirect(result.role === 'superadmin' ? '/admin/plataforma' : '/admin/dashboard')
}

/** Server Action de logout. */
export async function logoutAction(): Promise<void> {
  await destroySession()
  redirect('/admin/login')
}
