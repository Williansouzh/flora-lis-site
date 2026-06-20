export type AdminRole = 'master' | 'gerente'

export interface AdminUser {
  id: string
  name: string
  email: string
  passwordHash: string // bcrypt
  role: AdminRole
  createdAt: string
}

/** Versão segura, sem o hash da senha — único formato exposto fora do servidor. */
export type SafeAdminUser = Omit<AdminUser, 'passwordHash'>

/** Conteúdo do token de sessão (JWT em cookie httpOnly). */
export interface SessionPayload {
  sub: string
  name: string
  email: string
  role: AdminRole
}
