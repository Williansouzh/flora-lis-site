/**
 * Papéis do sistema. `superadmin` administra a PLATAFORMA (todas as lojas);
 * `master`/`gerente` administram o painel de UMA loja; `customer` é o cliente
 * da loja (login opcional para fazer pedidos).
 */
export const ROLES = ['superadmin', 'master', 'gerente', 'customer'] as const;
export type Role = (typeof ROLES)[number];

export const ADMIN_ROLES: Role[] = ['superadmin', 'master', 'gerente'];

/** Conteúdo do token JWT assinado pela API. */
export interface JwtPayload {
  sub: string;
  email: string;
  name: string;
  role: Role;
  /** Loja à qual a sessão pertence. Ausente apenas em tokens legados. */
  tenantId?: string;
  /** Versão persistida da sessão administrativa; mudança revoga tokens antigos. */
  sessionVersion?: number;
  /** ID do superadmin quando a sessão é de suporte (impersonation). */
  impersonatedBy?: string;
}

/** Usuário autenticado anexado à request (`req.user`). */
export type AuthenticatedUser = JwtPayload;
