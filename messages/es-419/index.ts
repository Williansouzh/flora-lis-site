import adminCoupons from './admin/coupons.json'
import adminExports from './admin/exports.json'
import adminFinance from './admin/finance.json'
import adminFiscal from './admin/fiscal.json'
import adminNav from './admin/nav.json'
import adminOrders from './admin/orders.json'
import adminPdv from './admin/pdv.json'
import adminProducts from './admin/products.json'
import adminSettings from './admin/settings.json'
import adminTeam from './admin/team.json'
import common from './common.json'
import errors from './errors.json'
import orders from './orders.json'
import products from './products.json'
import storefront from './storefront.json'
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
    coupons: adminCoupons,
    exports: adminExports,
    finance: adminFinance,
    fiscal: adminFiscal,
    nav: adminNav, orders: adminOrders,
    pdv: adminPdv,
    products: adminProducts,
    settings: adminSettings,
    team: adminTeam,
  },
  common,
  errors,
  orders,
  products,
  storefront,
  validation,
}

export default messages
