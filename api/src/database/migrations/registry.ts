import type { Migration } from './types';
import indicesCriticos from './0001-indices-criticos-de-transacao';
import backfillGoLive from './0002-backfill-golive';
import baseFiscal from './0003-base-fiscal';
import competitiveFoundation from './0004-competitive-foundation';
import financialFoundation from './0005-financial-foundation';
import fourPlanPackaging from './0006-four-plan-packaging';
import loyaltyFoundation from './0007-loyalty-foundation';
import variantIdentities from './0008-variant-identities';
import inventoryItems from './0009-inventory-items';
import compositionTemplates from './0010-composition-templates';
import categoryCollections from './0011-category-collections';
import orderSnapshots from './0012-order-snapshots';
import stateTransitionKernel from './0013-state-transition-kernel';
import paymentLedger from './0014-payment-ledger';
import manualPixConfirmation from './0015-manual-pix-confirmation';
import stockBalanceProjection from './0016-stock-balance-projection';
import stockReconciliation from './0017-stock-reconciliation';
import stockReservations from './0018-stock-reservations';
import atomicFefo from './0019-atomic-fefo';
import deliveryCapacity from './0020-delivery-capacity';
import deliveryPromise from './0021-delivery-promise';
import availabilityQuote from './0022-availability-quote';
import checkoutWorkflow from './0023-checkout-workflow';
import fulfillment from './0024-fulfillment';
import assemblyJobs from './0025-assembly-jobs';
import materialConsumption from './0026-material-consumption';
import substitutionConsent from './0027-substitution-consent';
import customQuotes from './0028-custom-quotes';
import reliableDelivery from './0029-reliable-delivery';
import whatsappChannel from './0030-whatsapp-channel';
import capabilityPermissions from './0031-capability-permissions';
import operationalAnalytics from './0032-operational-analytics';
import lightProcurement from './0033-light-procurement';
import inventorySourceCutover from './0034-inventory-source-cutover';
import tenantLocaleRegion from './0035-tenant-locale-region';
import adminUserLocale from './0036-admin-user-locale';
import customerLocale from './0037-customer-locale';

/**
 * Registro ordenado de TODAS as migrações. Novas migrações entram sempre no
 * fim, com o próximo prefixo numérico. Nunca remova nem reordene entradas já
 * aplicadas em qualquer ambiente — o runner valida ids únicos e ordem
 * crescente e recusa um registry inconsistente.
 */
export const migrations: Migration[] = [
  indicesCriticos,
  backfillGoLive,
  baseFiscal,
  competitiveFoundation,
  financialFoundation,
  fourPlanPackaging,
  loyaltyFoundation,
  variantIdentities,
  inventoryItems,
  compositionTemplates,
  categoryCollections,
  orderSnapshots,
  stateTransitionKernel,
  paymentLedger,
  manualPixConfirmation,
  stockBalanceProjection,
  stockReconciliation,
  stockReservations,
  atomicFefo,
  deliveryCapacity,
  deliveryPromise,
  availabilityQuote,
  checkoutWorkflow,
  fulfillment,
  assemblyJobs,
  materialConsumption,
  substitutionConsent,
  customQuotes,
  reliableDelivery,
  whatsappChannel,
  capabilityPermissions,
  operationalAnalytics,
  lightProcurement,
  inventorySourceCutover,
  tenantLocaleRegion,
  adminUserLocale,
  customerLocale,
];
