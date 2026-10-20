import { apiFetch } from '@/lib/api/client'

/** Ações auditadas — espelha `AUDIT_ACTIONS` na API. */
export const AUDIT_ACTIONS = [
  'settings.updated',
  'settings.pix_changed',
  'settings.gateway_changed',
  'order.status_changed',
  'order.refund_succeeded',
  'order.refund_failed',
  'order.payment_fallback',
  'order.payment_initialization_failed',
  'order.payment_initialization_recovered',
  'product.created',
  'product.updated',
  'product.deleted',
  'coupon.created',
  'coupon.deleted',
  'team.member_added',
  'team.member_removed',
  'team.password_reset',
  'plan.changed',
  'domain.changed',
  'auth.app_pairing',
] as const
export type AuditAction = (typeof AUDIT_ACTIONS)[number]

export const AUDIT_ACTION_LABELS: Record<AuditAction, string> = {
  'settings.updated': 'Configurações alteradas',
  'settings.pix_changed': 'Chave Pix alterada',
  'settings.gateway_changed': 'Gateway de pagamento alterado',
  'order.status_changed': 'Status de pedido alterado',
  'order.refund_succeeded': 'Reembolso confirmado',
  'order.refund_failed': 'Reembolso falhou',
  'order.payment_fallback': 'Contingência de pagamento ativada',
  'order.payment_initialization_failed': 'Inicialização do pagamento falhou',
  'order.payment_initialization_recovered': 'Inicialização do pagamento recuperada',
  'product.created': 'Produto criado',
  'product.updated': 'Produto atualizado',
  'product.deleted': 'Produto excluído',
  'coupon.created': 'Cupom criado',
  'coupon.deleted': 'Cupom excluído',
  'team.member_added': 'Membro adicionado',
  'team.member_removed': 'Membro removido',
  'team.password_reset': 'Senha redefinida',
  'plan.changed': 'Plano alterado',
  'domain.changed': 'Domínio próprio alterado',
  'auth.app_pairing': 'QR code do app móvel gerado',
}

/** Ações que mexem em dinheiro — destacadas na lista. */
export const SENSITIVE_ACTIONS: ReadonlySet<string> = new Set([
  'settings.pix_changed',
  'settings.gateway_changed',
  'order.payment_fallback',
  'order.payment_initialization_failed',
  'order.refund_failed',
  'plan.changed',
])

export interface AuditLogEntry {
  id: string
  action: AuditAction
  actorEmail: string
  actorRole: string
  entity: string
  entityId: string
  summary: string
  changedFields: string[]
  ip: string
  createdAt: string
}

export interface AuditPage {
  items: AuditLogEntry[]
  total: number
  pages: number
}

export class ApiAuditRepository {
  list(page = 1, action?: string): Promise<AuditPage> {
    return apiFetch<AuditPage>('/audit', {
      auth: 'admin',
      query: { page, limit: 50, action },
    })
  }
}
