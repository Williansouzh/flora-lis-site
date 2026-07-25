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
  /** Teto de armazenamento de imagens, em bytes. */
  maxStorageBytes: number;
}

export const PLAN_LIMITS: Record<TenantPlan, PlanLimits> = {
  free: {
    maxProducts: 25,
    maxImagesPerProduct: 3,
    allowPaymentGateway: false,
    allowCustomDomain: false,
    maxStorageBytes: 250 * 1024 * 1024, // 250 MB
  },
  pro: {
    maxProducts: null,
    maxImagesPerProduct: 8,
    allowPaymentGateway: true,
    allowCustomDomain: true,
    maxStorageBytes: 5 * 1024 * 1024 * 1024, // 5 GB
  },
};

export const PLAN_LABELS: Record<TenantPlan, string> = {
  free: 'Grátis',
  pro: 'Profissional',
};
