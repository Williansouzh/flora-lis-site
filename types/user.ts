export type AdminRole = 'superadmin' | 'master' | 'gerente'

/** Conteúdo do token de sessão de admin (JWT em cookie httpOnly). */
export interface SessionPayload {
  sub: string
  name: string
  email: string
  role: AdminRole
  tenantId?: string
}
