/**
 * Papéis do sistema. `superadmin` administra a PLATAFORMA (todas as lojas);
 * `master`/`gerente` administram o painel de UMA loja; `caixa` é o operador de
 * balcão (só PDV + Caixa, sem o resto do painel); `customer` é o cliente da
 * loja (login opcional para fazer pedidos).
 */
export const ROLES = ['superadmin', 'master', 'gerente', 'caixa', 'customer'] as const;
export type Role = (typeof ROLES)[number];

export const ADMIN_ROLES: Role[] = ['superadmin', 'master', 'gerente'];

/**
 * Quem pode operar o PDV e o Caixa: os admins da loja MAIS o operador de
 * balcão (`caixa`). Usado nas rotas de venda/caixa e na leitura de produtos que
 * a tela do PDV precisa — nunca nas rotas de configuração/gestão da loja.
 */
export const POS_ROLES: Role[] = ['superadmin', 'master', 'gerente', 'caixa'];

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
  /**
   * Idioma escolhido pelo operador. Viaja no token para que o middleware
   * possa resolvê-lo no EDGE, sem consulta ao banco — o `proxy.ts` já
   * verifica este JWT em toda request de /admin com `jose`.
   */
  locale?: string;
}

/** Usuário autenticado anexado à request (`req.user`). */
export type AuthenticatedUser = JwtPayload;
