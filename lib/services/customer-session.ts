import 'server-only'
import { cookies } from 'next/headers'
import { verifyToken } from './session'

/**
 * Sessão do CLIENTE (login opcional da loja). Token emitido pela API e guardado
 * em cookie httpOnly próprio, separado do cookie de admin.
 */
export const CUSTOMER_COOKIE = 'flora_customer'
const CUSTOMER_MAX_AGE = 60 * 60 * 24 * 7 // 7 dias

export interface CustomerSession {
  sub: string
  name: string
  email: string
}

export async function getCustomerSession(): Promise<CustomerSession | null> {
  const token = (await cookies()).get(CUSTOMER_COOKIE)?.value
  const payload = await verifyToken(token)
  if (!payload || payload.role !== 'customer') return null
  return { sub: payload.sub, name: payload.name, email: payload.email }
}

export async function setCustomerSession(token: string): Promise<void> {
  const store = await cookies()
  store.set(CUSTOMER_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: CUSTOMER_MAX_AGE,
  })
}

export async function destroyCustomerSession(): Promise<void> {
  const store = await cookies()
  store.delete(CUSTOMER_COOKIE)
}
