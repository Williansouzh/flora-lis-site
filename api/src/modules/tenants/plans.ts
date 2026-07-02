import type { TenantPlan } from './schemas/tenant.schema';

/** Limites e permissões de cada plano do SaaS. */
export interface PlanLimits {
  /** Máximo de produtos ativos+inativos no catálogo. null = ilimitado. */
  maxProducts: number | null;
  /** Máximo de fotos por produto. */
  maxImagesPerProduct: number;
  /** Pode receber via gateway (Mercado Pago) em vez de Pix manual. */
  allowPaymentGateway: boolean;
  /** Pode apontar domínio próprio para a loja. */
  allowCustomDomain: boolean;
}

export const PLAN_LIMITS: Record<TenantPlan, PlanLimits> = {
  free: {
    maxProducts: 25,
    maxImagesPerProduct: 3,
    allowPaymentGateway: false,
    allowCustomDomain: false,
  },
  pro: {
    maxProducts: null,
    maxImagesPerProduct: 8,
    allowPaymentGateway: true,
    allowCustomDomain: true,
  },
};

export const PLAN_LABELS: Record<TenantPlan, string> = {
  free: 'Grátis',
  pro: 'Profissional',
};
