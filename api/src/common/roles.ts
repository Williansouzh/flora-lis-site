/**
 * Papéis do sistema. `master`/`gerente` são administradores do painel;
 * `customer` é o cliente da loja (login opcional para fazer pedidos).
 */
export const ROLES = ['master', 'gerente', 'customer'] as const;
export type Role = (typeof ROLES)[number];

export const ADMIN_ROLES: Role[] = ['master', 'gerente'];

/** Conteúdo do token JWT assinado pela API. */
export interface JwtPayload {
  sub: string;
  email: string;
  name: string;
  role: Role;
}

/** Usuário autenticado anexado à request (`req.user`). */
export type AuthenticatedUser = JwtPayload;
