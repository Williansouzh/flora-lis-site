export type AdminRole = 'superadmin' | 'master' | 'gerente' | 'caixa'

/** Conteúdo do token de sessão de admin (JWT em cookie httpOnly). */
export interface SessionPayload {
  sub: string
  name: string
  email: string
  role: AdminRole
  tenantId?: string
  /** Presente quando a sessão é de suporte (superadmin entrou como a loja). */
  impersonatedBy?: string
  /** Idioma do painel escolhido pelo operador; ausente = não escolheu. */
  locale?: string
}
