/**
 * Planner FEFO: decide de quais lotes sai a quantidade pedida, sem tocar no
 * banco. Sendo função pura, a ordem de consumo é testável e determinística —
 * e a regra floral ("o que vence antes sai antes") deixa de depender de quem
 * chamou o repositório.
 */

export interface AllocatableLot {
  id: string;
  quantity: number;
  version: number;
  expiresAt: Date | null;
  createdAt: Date;
  unitCost: number | null;
}

export interface PlannedAllocation {
  lotId: string;
  quantity: number;
  version: number;
  unitCost: number | null;
  expiresAt: Date | null;
}

export interface FefoPlan {
  allocations: PlannedAllocation[];
  /** Quanto faltou. Zero significa plano completo. */
  shortfall: number;
}

/**
 * Ordem de consumo: validade mais próxima primeiro; lote sem validade por
 * último (não estraga, então segura para depois); empate resolve pelo mais
 * antigo, para o estoque girar.
 */
export function sortForFefo(lots: AllocatableLot[]): AllocatableLot[] {
  return [...lots].sort((left, right) => {
    if (left.expiresAt && right.expiresAt) {
      const diff = left.expiresAt.getTime() - right.expiresAt.getTime();
      if (diff !== 0) return diff;
      return left.createdAt.getTime() - right.createdAt.getTime();
    }
    if (left.expiresAt) return -1;
    if (right.expiresAt) return 1;
    return left.createdAt.getTime() - right.createdAt.getTime();
  });
}

/**
 * Monta o plano. Alocação parcial é proibida por contrato: quem chamou recebe
 * o `shortfall` e decide — consumir metade calado seria criar um estoque que
 * ninguém consegue explicar depois.
 */
export function planFefo(
  lots: AllocatableLot[],
  quantity: number,
): FefoPlan {
  if (!Number.isInteger(quantity) || quantity <= 0) {
    return { allocations: [], shortfall: 0 };
  }

  const allocations: PlannedAllocation[] = [];
  let remaining = quantity;

  for (const lot of sortForFefo(lots)) {
    if (remaining <= 0) break;
    if (lot.quantity <= 0) continue;
    const take = Math.min(remaining, lot.quantity);
    allocations.push({
      lotId: lot.id,
      quantity: take,
      version: lot.version,
      unitCost: lot.unitCost,
      expiresAt: lot.expiresAt,
    });
    remaining -= take;
  }

  if (remaining > 0) return { allocations: [], shortfall: remaining };
  return { allocations, shortfall: 0 };
}
