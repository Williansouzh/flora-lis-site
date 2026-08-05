import type { LoyaltyTier } from './schemas/loyalty-program.schema';

/**
 * Níveis padrão do "Jardim do Cliente". Nascem com a loja e podem ser
 * reescritos no painel.
 *
 * Os requisitos foram calibrados contra o catálogo real de uma floricultura:
 * a proposta original ("20 flores diferentes") é inalcançável porque nenhuma
 * loja tem 20 categorias — um nível que ninguém atinge não fideliza, frustra.
 * Aqui o topo pede 6 categorias distintas, que é o teto realista, e usa o
 * valor gasto como a alavanca que continua subindo.
 *
 * Os percentuais somam com o teto de `maxTotalDiscountPercent` (padrão 30%),
 * então nenhum nível sozinho consegue furar a margem.
 */
export const DEFAULT_TIERS: LoyaltyTier[] = [
  {
    key: 'semente',
    name: 'Semente',
    minOrders: 1,
    minFlowerKinds: 0,
    minSpent: 0,
    discountPercent: 0,
    freeShipping: false,
  },
  {
    key: 'broto',
    name: 'Broto',
    minOrders: 3,
    minFlowerKinds: 0,
    minSpent: 0,
    discountPercent: 5,
    freeShipping: false,
  },
  {
    key: 'jardineiro',
    name: 'Jardineiro Aprendiz',
    minOrders: 5,
    minFlowerKinds: 3,
    minSpent: 50_000,
    discountPercent: 8,
    freeShipping: true,
  },
  {
    key: 'florista_vip',
    name: 'Florista VIP',
    minOrders: 8,
    minFlowerKinds: 4,
    minSpent: 100_000,
    discountPercent: 12,
    freeShipping: true,
  },
  {
    key: 'jardim_eterno',
    name: 'Jardim Eterno',
    minOrders: 15,
    minFlowerKinds: 6,
    minSpent: 300_000,
    discountPercent: 15,
    freeShipping: true,
  },
];

export interface TierProgressInput {
  ordersCount: number;
  flowerKinds: number;
  totalSpent: number;
}

export interface TierProgress {
  /** Nível vigente, ou `null` quando ainda não alcançou o primeiro. */
  current: LoyaltyTier | null;
  /** Próximo nível, ou `null` quando já está no topo. */
  next: LoyaltyTier | null;
  /** Fração 0–1 do caminho até o próximo nível (o requisito mais atrasado). */
  progress: number;
  /** O que ainda falta para o próximo nível. */
  missing: { orders: number; flowerKinds: number; spent: number };
}

/**
 * Resolve o nível alcançado. Um cliente ocupa o ÚLTIMO nível cujos requisitos
 * cumpre inteiramente — a ordem da lista é a ordem de progressão, e níveis
 * fora de ordem no painel não quebram o cálculo porque a busca é linear e
 * pega o último que passa.
 *
 * Nível nunca é rebaixado por este cálculo em si; quem decide se um estorno
 * derruba de nível é o serviço de contas, que reexecuta isto sobre os totais
 * já corrigidos. Manter a função sem memória é o que a torna testável.
 */
export function resolveTier(
  tiers: LoyaltyTier[],
  input: TierProgressInput,
): TierProgress {
  const reached: LoyaltyTier[] = [];
  const pending: LoyaltyTier[] = [];
  for (const tier of tiers) {
    if (meets(tier, input)) reached.push(tier);
    else pending.push(tier);
  }

  const current = reached.length ? reached[reached.length - 1] : null;
  const next = pending.length ? pending[0] : null;

  if (!next) {
    return {
      current,
      next: null,
      progress: 1,
      missing: { orders: 0, flowerKinds: 0, spent: 0 },
    };
  }

  const missing = {
    orders: Math.max(0, next.minOrders - input.ordersCount),
    flowerKinds: Math.max(0, next.minFlowerKinds - input.flowerKinds),
    spent: Math.max(0, next.minSpent - input.totalSpent),
  };

  // O progresso mostrado é o do requisito MAIS ATRASADO: prometer "90%" quando
  // falta metade do valor gasto é a forma mais rápida de perder a confiança.
  const ratios = [
    ratio(input.ordersCount, next.minOrders),
    ratio(input.flowerKinds, next.minFlowerKinds),
    ratio(input.totalSpent, next.minSpent),
  ];

  return { current, next, progress: Math.min(...ratios), missing };
}

function meets(tier: LoyaltyTier, input: TierProgressInput): boolean {
  return (
    input.ordersCount >= tier.minOrders &&
    input.flowerKinds >= tier.minFlowerKinds &&
    input.totalSpent >= tier.minSpent
  );
}

function ratio(value: number, target: number): number {
  if (target <= 0) return 1;
  return Math.min(1, Math.max(0, value / target));
}
