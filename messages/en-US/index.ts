import adminAppearance from './admin/appearance.json'
import adminAuth from './admin/auth.json'
import adminCampaigns from './admin/campaigns.json'
import adminCommercial from './admin/commercial.json'
import adminCoupons from './admin/coupons.json'
import adminCrm from './admin/crm.json'
import adminCustomOrders from './admin/custom-orders.json'
import adminDomain from './admin/domain.json'
import adminEvents from './admin/events.json'
import adminExports from './admin/exports.json'
import adminFinance from './admin/finance.json'
import adminFiscal from './admin/fiscal.json'
import adminHelp from './admin/help.json'
import adminIntegrations from './admin/integrations.json'
import adminLogistics from './admin/logistics.json'
import adminMobileApp from './admin/mobile-app.json'
import adminNav from './admin/nav.json'
import adminOnboarding from './admin/onboarding.json'
import adminOrders from './admin/orders.json'
import adminPdv from './admin/pdv.json'
import adminPlatform from './admin/platform.json'
import adminProducts from './admin/products.json'
import adminRegister from './admin/register.json'
import adminPlan from './admin/plan.json'
import adminReports from './admin/reports.json'
import adminPrivacy from './admin/privacy.json'
import adminReviews from './admin/reviews.json'
import adminSettings from './admin/settings.json'
import adminShell from './admin/shell.json'
import adminShipping from './admin/shipping.json'
import adminShowcase from './admin/showcase.json'
import adminTeam from './admin/team.json'
import adminTransfer from './admin/transfer.json'
import common from './common.json'
import customOrder from './custom-order.json'
import errors from './errors.json'
import locales from './locales.json'
import orders from './orders.json'
import plans from './plans.json'
import platform from './platform.json'
import products from './products.json'
import storefront from './storefront.json'
import theme from './theme.json'
import validation from './validation.json'

/**
 * Baseline em ARQUIVO. A tradução real vive no banco (painel do superadmin);
 * este arquivo existe para o gate de CI e como piso de emergência.
 *
 * É daqui que sai o tipo `Messages` (ver `global.d.ts`), então este catálogo é
 * a fonte da FORMA das chaves — o painel do superadmin edita valores, nunca
 * cria chaves. Também é a rede de segurança: se o banco de overrides estiver
 * vazio ou fora do ar, é isto que a tela renderiza.
 */
const messages = {
  admin: {
    appearance: adminAppearance,
    auth: adminAuth,
    campaigns: adminCampaigns,
    commercial: adminCommercial,
    coupons: adminCoupons,
    crm: adminCrm,
    customOrders: adminCustomOrders,
    domain: adminDomain,
    events: adminEvents,
    exports: adminExports,
    finance: adminFinance,
    fiscal: adminFiscal,
    help: adminHelp,
    integrations: adminIntegrations,
    logistics: adminLogistics,
    mobileApp: adminMobileApp,
    nav: adminNav,
    onboarding: adminOnboarding,
    orders: adminOrders,
    pdv: adminPdv,
    platform: adminPlatform,
    products: adminProducts,
    register: adminRegister,
    plan: adminPlan,
    reports: adminReports,
    privacy: adminPrivacy,
    reviews: adminReviews,
    settings: adminSettings,
    shell: adminShell,
    shipping: adminShipping,
    showcase: adminShowcase,
    team: adminTeam,
    transfer: adminTransfer,
  },
  common,
  customOrder,
  errors,
  locales,
  orders,
  plans,
  platform,
  products,
  storefront,
  theme,
  validation,
}

export default messages
