import 'server-only'
import { getTranslations } from 'next-intl/server'
import type {
  CustomOrderBudgetRange,
  CustomOrderColorPalette,
  CustomOrderContainer,
  CustomOrderFlowerPreference,
  CustomOrderOccasion,
  CustomOrderSize,
  CustomOrderStatus,
} from '@/types/custom-order'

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

/**
 * Rótulos do configurador de pedido personalizado.
 *
 * Vão juntos num objeto só porque o formulário da vitrine é client e precisa
 * dos sete de uma vez: sete props separadas seriam ruído no call site sem
 * ganho nenhum.
 */
export interface CustomOrderLabels {
  occasion: Labels<CustomOrderOccasion>
  container: Labels<CustomOrderContainer>
  size: Labels<CustomOrderSize>
  colorPalette: Labels<CustomOrderColorPalette>
  flowerPreference: Labels<CustomOrderFlowerPreference>
  budget: Labels<CustomOrderBudgetRange>
  status: Labels<CustomOrderStatus>
}

export async function customOrderLabels(keys: {
  occasion: readonly CustomOrderOccasion[]
  container: readonly CustomOrderContainer[]
  size: readonly CustomOrderSize[]
  colorPalette: readonly CustomOrderColorPalette[]
  flowerPreference: readonly CustomOrderFlowerPreference[]
  budget: readonly CustomOrderBudgetRange[]
  status: readonly CustomOrderStatus[]
}): Promise<CustomOrderLabels> {
  const [occasion, container, size, colorPalette, flowerPreference, budget, status] =
    await Promise.all([
      serverLabels('customOrder.occasion', keys.occasion),
      serverLabels('customOrder.container', keys.container),
      serverLabels('customOrder.size', keys.size),
      serverLabels('customOrder.colorPalette', keys.colorPalette),
      serverLabels('customOrder.flowerPreference', keys.flowerPreference),
      serverLabels('customOrder.budget', keys.budget),
      serverLabels('customOrder.status', keys.status),
    ])
  return { occasion, container, size, colorPalette, flowerPreference, budget, status }
}
