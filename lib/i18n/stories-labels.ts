/**
 * Textos do carrossel de histórias.
 *
 * O componente é client (rolagem manual com setas), então não pode resolver
 * texto sozinho sem trazer o runtime ICU para o bundle da vitrine — ver
 * ADR-0010. Quem resolve é a home, no servidor; na prévia da tela Aparência, o
 * hook equivalente.
 */
export const STORY_KEYS = [
  'proposal',
  'newMother',
  'birthday',
  'memorial',
  'justBecause',
] as const

export interface StoriesLabels {
  eyebrow: string
  /** Já resolvido com o nome da loja quando há um. */
  title: string
  description: string
  carousel: string
  previous: string
  next: string
  items: Record<
    (typeof STORY_KEYS)[number],
    { title: string; description: string }
  >
}

/**
 * Monta os textos a partir de um tradutor do namespace `storefront.home`.
 *
 * Serve ao servidor (home) e ao cliente (prévia da tela Aparência) — com duas
 * montagens, o título com o nome da loja apareceria certo numa e cru na outra.
 */
export function storiesLabelsFrom(
  t: (key: string, params?: Record<string, string>) => string,
  storeName?: string,
): StoriesLabels {
  return {
    eyebrow: t('stories.eyebrow'),
    /*
     * O título citava "Flora & Lis" fixo, o que fazia TODAS as lojas do SaaS
     * anunciarem a marca de outra floricultura. A variante com o nome vive no
     * catálogo porque a preposição muda de idioma para idioma — "pela Flora"
     * não vira "by Flora" trocando só a palavra.
     */
    title: storeName
      ? t('stories.titleWithStore', { store: storeName })
      : t('stories.title'),
    description: t('stories.description'),
    carousel: t('stories.carousel'),
    previous: t('stories.previous'),
    next: t('stories.next'),
    items: Object.fromEntries(
      STORY_KEYS.map((key) => [
        key,
        {
          title: t(`stories.${key}.title`),
          description: t(`stories.${key}.description`),
        },
      ]),
    ) as StoriesLabels['items'],
  }
}
