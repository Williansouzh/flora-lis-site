import type { TenantPlan } from './schemas/tenant.schema';

/**
 * Limites e permissões de cada plano do SaaS.
 *
 * Fair-use: a auditoria apontou que o pro ILIMITADO descola receita de custo.
 * Os três vetores de custo são acatados aqui:
 *  - catálogo (`maxProducts`) e armazenamento (`maxStorageBytes`) têm teto
 *    aplicado na criação/upload — bounded por construção;
 *  - throughput de pedidos (`maxOrdersPerMonth`) é MEDIDO e exposto no painel
 *    (`/tenants/me` → usage), servindo de sinal de fair-use. Não bloqueia o
 *    checkout do comprador (barrar um buyer por causa do plano da loja seria
 *    pior que o problema); enforcement duro/tier de maior volume é decisão de
 *    embalagem — ver docs/PACKAGING_ROADMAP.md.
 * `null` = sem teto (reservado para um futuro tier de alto volume).
 */
export interface PlanLimits {
  /** Máximo de produtos ativos+inativos no catálogo. null = ilimitado. */
  maxProducts: number | null;
  /** Máximo de fotos por produto. */
  maxImagesPerProduct: number;
  /** Teto de fair-use de pedidos/mês (medido e exposto). null = sem teto. */
  maxOrdersPerMonth: number | null;
  /** Pode receber via gateway (Mercado Pago) em vez de Pix manual. */
  allowPaymentGateway: boolean;
  /** Pode configurar e emitir documentos fiscais. */
  allowFiscal: boolean;
  /** Pode apontar domínio próprio para a loja. */
  allowCustomDomain: boolean;
  /** Teto de armazenamento de imagens, em bytes. */
  maxStorageBytes: number;
}

export const PLAN_LIMITS: Record<TenantPlan, PlanLimits> = {
  free: {
    maxProducts: 25,
    maxImagesPerProduct: 3,
    maxOrdersPerMonth: 100,
    allowPaymentGateway: false,
    allowFiscal: false,
    allowCustomDomain: false,
    maxStorageBytes: 250 * 1024 * 1024, // 250 MB
  },
  pro: {
    // Teto de fair-use, não de monetização: uma floricultura real não chega
    // perto. Existe para conter abuso e sinalizar quando um tier maior faz
    // sentido — o pro deixa de ser "ilimitado" (custo sem teto).
    maxProducts: 5000,
    maxImagesPerProduct: 8,
    maxOrdersPerMonth: 5000,
    allowPaymentGateway: true,
    allowFiscal: true,
    allowCustomDomain: true,
    maxStorageBytes: 5 * 1024 * 1024 * 1024, // 5 GB
  },
};

export const PLAN_LABELS: Record<TenantPlan, string> = {
  free: 'Grátis',
  pro: 'Profissional',
};
