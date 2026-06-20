'use server'

import { redirect } from 'next/navigation'
import { loginSchema } from '@/lib/validations/auth'
import {
  authenticate,
  createUserSession,
  destroySession,
} from '@/lib/services/auth.service'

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

  const user = await authenticate(parsed.data.email, parsed.data.password)
  if (!user) {
    return { error: 'E-mail ou senha incorretos.' }
  }

  await createUserSession(user)
  redirect('/admin/dashboard')
}

/** Server Action de logout. */
export async function logoutAction(): Promise<void> {
  await destroySession()
  redirect('/admin/login')
}
