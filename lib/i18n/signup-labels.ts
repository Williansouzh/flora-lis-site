/**
 * Textos do formulário de criação de loja.
 *
 * O formulário é client (estado, validação, envio), então recebe o texto
 * pronto: um `useTranslations` aqui traria o runtime ICU para o bundle do site
 * de vendas, que é a primeira página que um lojista em potencial abre — e a
 * primeira a ser medida por Core Web Vitals.
 */
export const SIGNUP_KEYS = [
  'title',
  'plan',
  'storeName',
  'storeNamePlaceholder',
  'address',
  'addressPlaceholder',
  'style',
  'credentials',
  'name',
  'email',
  'password',
  'submitPaid',
  'submitFree',
  'created',
  'createdOnline',
  'freeHelp',
  'goActivate',
  'goPanel',
  'failed',
  'unexpected',
] as const

export interface SignupLabels extends Record<
  (typeof SIGNUP_KEYS)[number],
  string
> {
  /** Nome de cada plano, do catálogo `plans`. */
  planNames: Record<string, string>
  /**
   * A linha de apoio de cada plano, JÁ RESOLVIDA.
   *
   * Eram duas funções (`freeHint(max)`, `paidHint(price)`) e não podiam ser:
   * este objeto atravessa a fronteira server→client, e o React não serializa
   * função — a página respondia 500 em produção com typecheck, lint e testes
   * todos verdes. O servidor conhece o preço e o teto de produtos, então
   * resolve as quatro linhas antes de entregar.
   */
  planHints: Record<string, string>
  /** Nó React: "Plano" vai em negrito no meio da frase. Elemento serializa. */
  activateHint: import('react').ReactNode
}
