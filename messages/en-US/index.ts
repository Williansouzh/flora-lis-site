import adminNav from './admin/nav.json'
import common from './common.json'
import errors from './errors.json'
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
  admin: { nav: adminNav },
  common,
  errors,
  validation,
}

export default messages
