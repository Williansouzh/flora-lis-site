import type { AdminRole } from 'src/modules/users/schemas/admin-user.schema';

/**
 * Catálogo de capabilities (D-002, D-024).
 *
 * Uma capability é uma **decisão de negócio**, não uma rota: "pode estornar",
 * "pode conferir estoque". O papel continua existindo e define o conjunto
 * padrão; a concessão por usuário só ajusta esse conjunto para mais ou para
 * menos. Sem isso, dar acesso ao estorno para um funcionário obrigava a
 * promovê-lo a dono da loja.
 */
export const CAPABILITIES = [
  'catalog.manage',
  'inventory.manage',
  'inventory.reconcile',
  'orders.manage',
  'orders.refund',
  'production.manage',
  'quotes.manage',
  'communications.manage',
  'channel.manage',
  'integrations.manage',
  'settings.manage',
  'team.manage',
  'finance.read',
  'pos.operate',
] as const;
export type Capability = (typeof CAPABILITIES)[number];

/** O que cada capability autoriza, na língua de quem administra a loja. */
export const CAPABILITY_LABELS: Record<Capability, string> = {
  'catalog.manage': 'Gerenciar catálogo, coleções e composições',
  'inventory.manage': 'Gerenciar estoque, lotes e movimentações',
  'inventory.reconcile': 'Solicitar e concluir conferências de estoque',
  'orders.manage': 'Acompanhar e mover pedidos',
  'orders.refund': 'Cancelar pedido com estorno ao cliente',
  'production.manage': 'Operar a fila de montagem, consumo e perdas',
  'quotes.manage': 'Orçar e converter pedidos personalizados',
  'communications.manage': 'Editar textos de mensagens e ver o log de entrega',
  'channel.manage': 'Configurar o canal de WhatsApp',
  'integrations.manage': 'Configurar webhooks e integrações',
  'settings.manage': 'Alterar as configurações da loja',
  'team.manage': 'Gerenciar a equipe e as permissões',
  'finance.read': 'Ver financeiro e relatórios',
  'pos.operate': 'Operar o PDV e o caixa',
};

/**
 * Conjunto padrão por papel — deliberadamente **igual ao acesso de hoje**.
 *
 * A matriz existe para que a mudança não tire nada de ninguém: quem podia
 * estornar continua podendo. O ganho aparece na concessão por usuário, não
 * numa reinterpretação silenciosa dos papéis. `superadmin` não aparece aqui:
 * ele administra a plataforma e passa por definição.
 */
export const DEFAULT_CAPABILITIES_BY_ROLE: Record<
  Exclude<AdminRole, 'superadmin'>,
  readonly Capability[]
> = {
  master: CAPABILITIES,
  // Hoje o gerente faz tudo no painel menos mexer na equipe.
  gerente: CAPABILITIES.filter((capability) => capability !== 'team.manage'),
  caixa: ['pos.operate'],
};

export function defaultCapabilitiesFor(role: string): readonly Capability[] {
  if (role === 'superadmin') return CAPABILITIES;
  return (
    DEFAULT_CAPABILITIES_BY_ROLE[
      role as Exclude<AdminRole, 'superadmin'>
    ] ?? []
  );
}

export function isCapability(value: string): value is Capability {
  return (CAPABILITIES as readonly string[]).includes(value);
}
