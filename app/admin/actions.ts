'use server'

import { redirect } from 'next/navigation'
import { loginSchema } from '@/lib/validations/auth'
import { loginAdmin, destroySession } from '@/lib/services/auth.service'

export interface LoginState {
  error?: string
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

  const ok = await loginAdmin(parsed.data.email, parsed.data.password)
  if (!ok) {
    return { error: 'E-mail ou senha incorretos.' }
  }

  redirect('/admin/dashboard')
}

/** Server Action de logout. */
export async function logoutAction(): Promise<void> {
  await destroySession()
  redirect('/admin/login')
}
