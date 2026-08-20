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
  /** Máximo de usuários administrativos, incluindo o proprietário. */
  maxUsers: number;
  allowPdv: boolean;
  allowFinance: boolean;
  allowCrm: boolean;
  allowCommercial: boolean;
  allowIntegrations: boolean;
  /**
   * Canal de venda por WhatsApp (D-021). Fica do `pro` para cima: cada
   * conversa tem custo cobrado pela Meta, e uma loja no plano grátis — que
   * muitas vezes está só testando — não deveria gerar essa despesa.
   */
  allowWhatsapp: boolean;
  allowAdvancedReports: boolean;
  /**
   * Programa de fidelidade (pontos, cashback, níveis). Fica do `pro` para
   * cima: o cashback é passivo financeiro da loja, e uma loja no plano grátis
   * — que muitas vezes está só testando — não deveria conseguir emitir dívida
   * em mercadoria sem antes ter relatórios e CRM para acompanhá-la.
   */
  allowLoyalty: boolean;
}

export const PLAN_LIMITS: Record<TenantPlan, PlanLimits> = {
  free: {
    maxProducts: 25,
    maxImagesPerProduct: 3,
    maxOrdersPerMonth: 30,
    allowPaymentGateway: false,
    allowFiscal: false,
    allowCustomDomain: false,
    maxStorageBytes: 250 * 1024 * 1024, // 250 MB
    maxUsers: 1,
    allowPdv: false,
    allowFinance: false,
    allowCrm: false,
    allowCommercial: false,
    allowIntegrations: false,
    allowWhatsapp: false,
    allowAdvancedReports: false,
    allowLoyalty: false,
  },
  essential: {
    maxProducts: 150,
    maxImagesPerProduct: 5,
    maxOrdersPerMonth: 300,
    allowPaymentGateway: true,
    allowFiscal: false,
    allowCustomDomain: true,
    maxStorageBytes: 1024 * 1024 * 1024, // 1 GB
    maxUsers: 2,
    allowPdv: false,
    allowFinance: false,
    allowCrm: false,
    allowCommercial: false,
    allowIntegrations: false,
    allowWhatsapp: false,
    allowAdvancedReports: false,
    allowLoyalty: false,
  },
  pro: {
    // Teto de fair-use, não de monetização: uma floricultura real não chega
    // perto. Existe para conter abuso e sinalizar quando um tier maior faz
    // sentido — o pro deixa de ser "ilimitado" (custo sem teto).
    maxProducts: 1000,
    maxImagesPerProduct: 8,
    maxOrdersPerMonth: 1500,
    allowPaymentGateway: true,
    allowFiscal: false,
    allowCustomDomain: true,
    maxStorageBytes: 5 * 1024 * 1024 * 1024, // 5 GB
    maxUsers: 5,
    allowPdv: true,
    allowFinance: true,
    allowCrm: true,
    allowCommercial: true,
    allowIntegrations: false,
    allowWhatsapp: true,
    allowAdvancedReports: true,
    allowLoyalty: true,
  },
  complete: {
    maxProducts: 5000,
    maxImagesPerProduct: 8,
    maxOrdersPerMonth: 5000,
    allowPaymentGateway: true,
    allowFiscal: true,
    allowCustomDomain: true,
    maxStorageBytes: 20 * 1024 * 1024 * 1024, // 20 GB
    maxUsers: 15,
    allowPdv: true,
    allowFinance: true,
    allowCrm: true,
    allowCommercial: true,
    allowIntegrations: true,
    allowWhatsapp: true,
    allowAdvancedReports: true,
    allowLoyalty: true,
  },
};

export const PLAN_LABELS: Record<TenantPlan, string> = {
  free: 'Grátis',
  essential: 'Essencial',
  pro: 'Profissional',
  complete: 'Completo',
};

/** Ordem usada em upgrade/downgrade e na apresentação dos planos. */
export const PLAN_RANK: Record<TenantPlan, number> = {
  free: 0,
  essential: 1,
  pro: 2,
  complete: 3,
};
