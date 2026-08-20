/**
 * Avaliador puro de disponibilidade material (D-013).
 *
 * Recebe o que a receita exige e o que o estoque oferece para a data, e
 * responde quantas unidades dá para produzir — sem tocar no banco e sem
 * reservar nada. Cotação não é reserva: ela informa, e informar errado é
 * prometer flor que não existe.
 */

export interface MaterialRequirement {
  inventoryItemId: string;
  /** Quantidade por unidade do produto, já com a perda esperada. */
  quantityPerUnit: number;
  required: boolean;
  /** Linhas do mesmo grupo são alternativas entre si. */
  flexibleGroup: string | null;
}

export interface MaterialSupply {
  inventoryItemId: string;
  /** Saldo livre (`onHand - reserved`). */
  available: number;
  /** Quanto dos lotes ainda serve para a data prometida. */
  usable: number;
}

export interface MaterialShortage {
  inventoryItemId: string;
  needed: number;
  have: number;
}

export const AVAILABILITY_REASONS = [
  'available',
  'no_requirements',
  'missing_material',
  'insufficient_material',
  'expired_lots',
] as const;
export type AvailabilityReason = (typeof AVAILABILITY_REASONS)[number];

export interface AvailabilityResult {
  available: boolean;
  /** Quantas unidades do produto o estoque sustenta para a data. */
  maxQuantity: number;
  shortages: MaterialShortage[];
  reasons: AvailabilityReason[];
}

/** O que de fato dá para usar: saldo livre limitado pelos lotes válidos. */
function usableOf(supply: MaterialSupply | undefined): number {
  if (!supply) return 0;
  return Math.max(0, Math.min(supply.available, supply.usable));
}

/**
 * Quantas unidades saem de uma linha da receita. Arredonda para baixo: meia
 * haste não vira meio buquê.
 */
function unitsFromLine(
  requirement: MaterialRequirement,
  supply: MaterialSupply | undefined,
): number {
  if (requirement.quantityPerUnit <= 0) return Number.POSITIVE_INFINITY;
  return Math.floor(usableOf(supply) / requirement.quantityPerUnit);
}

export function evaluateAvailability(
  requirements: MaterialRequirement[],
  supplies: MaterialSupply[],
  quantity: number,
): AvailabilityResult {
  if (requirements.length === 0) {
    return {
      available: false,
      maxQuantity: 0,
      shortages: [],
      reasons: ['no_requirements'],
    };
  }

  const supplyByItem = new Map(
    supplies.map((supply) => [supply.inventoryItemId, supply]),
  );
  const reasons = new Set<AvailabilityReason>();
  const shortages: MaterialShortage[] = [];

  const groups = new Map<string, MaterialRequirement[]>();
  let maxQuantity = Number.POSITIVE_INFINITY;

  for (const requirement of requirements) {
    if (requirement.flexibleGroup) {
      const group = groups.get(requirement.flexibleGroup) ?? [];
      group.push(requirement);
      groups.set(requirement.flexibleGroup, group);
      continue;
    }
    if (!requirement.required) continue;

    const supply = supplyByItem.get(requirement.inventoryItemId);
    const units = unitsFromLine(requirement, supply);
    maxQuantity = Math.min(maxQuantity, units);

    const needed = requirement.quantityPerUnit * quantity;
    const have = usableOf(supply);
    if (have >= needed) continue;
    shortages.push({
      inventoryItemId: requirement.inventoryItemId,
      needed,
      have,
    });
    if (!supply || supply.available === 0) reasons.add('missing_material');
    else if (supply.usable < supply.available) reasons.add('expired_lots');
    else reasons.add('insufficient_material');
  }

  /*
   * Grupo flexível: basta UMA alternativa sustentar a quantidade. Qual delas
   * será usada — e se o comprador precisa consentir — é decisão do incremento
   * de substituição, não da cotação.
   */
  for (const [, alternatives] of groups) {
    const best = alternatives.reduce(
      (most, requirement) =>
        Math.max(most, unitsFromLine(requirement, supplyByItem.get(requirement.inventoryItemId))),
      0,
    );
    maxQuantity = Math.min(maxQuantity, best);
    if (best >= quantity) continue;
    const first = alternatives[0];
    shortages.push({
      inventoryItemId: first.inventoryItemId,
      needed: first.quantityPerUnit * quantity,
      have: usableOf(supplyByItem.get(first.inventoryItemId)),
    });
    reasons.add('insufficient_material');
  }

  const bounded = Number.isFinite(maxQuantity) ? Math.max(0, maxQuantity) : 0;
  const available = shortages.length === 0 && bounded >= quantity;
  if (available) reasons.add('available');

  return {
    available,
    maxQuantity: bounded,
    shortages,
    reasons: [...reasons],
  };
}
