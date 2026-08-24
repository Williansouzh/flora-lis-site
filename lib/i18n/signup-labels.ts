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
  /** Funções: o preço e o limite só existem depois de ler as configurações. */
  freeHint: (max: number) => string
  paidHint: (price: string) => string
  /** Nó React: "Plano" vai em negrito no meio da frase. */
  activateHint: import('react').ReactNode
  /** Nome de cada plano, do catálogo `plans`. */
  planNames: Record<string, string>
}
