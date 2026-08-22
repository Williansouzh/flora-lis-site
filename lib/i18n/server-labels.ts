import 'server-only'
import { getTranslations } from 'next-intl/server'

/**
 * Rótulos resolvidos no SERVIDOR e entregues como props a um Client Component.
 *
 * Por que isto existe em vez de o client component simplesmente chamar
 * `useTranslations`:
 *
 * A vitrine é MONOLÍNGUE por padrão — multi-idioma é opt-in por loja
 * (ADR-0010), e quase nenhuma ativa. Um client component que importa
 * `next-intl` arrasta ~11,7 KB de runtime ICU para o bundle de TODO visitante
 * de TODA loja, inclusive as que nunca vão traduzir nada. Contra um teto de
 * 440 KB que existe para proteger Core Web Vitals, essa é a troca errada.
 *
 * No painel o cálculo é outro — sessão autenticada, sem CWV em jogo, folga de
 * ~80 KB — e lá o hook é usado à vontade.
 *
 * Quando uma loja ativar um segundo idioma (Bloco E), vale reavaliar: aí o
 * runtime no cliente passa a pagar por si.
 */
export type Labels<K extends string> = Readonly<Record<K, string>>

/**
 * Resolve um conjunto fechado de chaves de um namespace.
 *
 *   const labels = await serverLabels('products.categories', PRODUCT_CATEGORIES)
 *   <ProductFilters categoryLabels={labels} />
 */
export async function serverLabels<K extends string>(
  namespace: string,
  keys: readonly K[],
): Promise<Labels<K>> {
  // `getTranslations` tipa a chave como literal do catálogo; aqui ela vem de
  // uma lista em runtime (o enum), então o cast é inevitável. O gate de CI e o
  // teste de catálogo é que garantem que a chave existe.
  const t = (await getTranslations(namespace)) as unknown as (
    key: string,
  ) => string
  return Object.fromEntries(keys.map((key) => [key, t(key)])) as Labels<K>
}
