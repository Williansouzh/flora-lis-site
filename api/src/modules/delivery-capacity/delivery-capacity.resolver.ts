import type { DeliveryWindow } from './delivery-windows';

export interface CapacityRuleLike {
  id: string;
  kind: 'recurring' | 'date' | 'blackout';
  weekday: number | null;
  date: string | null;
  window: DeliveryWindow | null;
  zoneId: string | null;
  capacity: number;
  cutoffMinutes: number;
  isActive: boolean;
  updatedAt?: Date;
}

export interface CapacityQuery {
  date: string;
  weekday: number;
  window: DeliveryWindow;
  zoneId: string | null;
}

export interface EffectiveCapacity {
  ruleId: string;
  blocked: boolean;
  capacity: number;
  cutoffMinutes: number;
  zoneId: string | null;
}

/** Blackout fecha a data; override de data vence a recorrente. */
const KIND_RANK: Record<CapacityRuleLike['kind'], number> = {
  blackout: 3,
  date: 2,
  recurring: 1,
};

function applies(rule: CapacityRuleLike, query: CapacityQuery): boolean {
  if (!rule.isActive) return false;
  if (rule.window && rule.window !== query.window) return false;
  if (rule.zoneId && rule.zoneId !== query.zoneId) return false;
  if (rule.kind === 'recurring') return rule.weekday === query.weekday;
  return rule.date === query.date;
}

/** Regra mais específica vence: janela pesa mais que zona, e ambas pesam. */
function specificity(rule: CapacityRuleLike): number {
  return (rule.window ? 2 : 0) + (rule.zoneId ? 1 : 0);
}

/**
 * Escolhe a regra vigente para data/janela/zona. Devolve `null` quando não há
 * regra — e ausência de regra significa capacidade ilimitada, que é como a
 * loja funcionava antes de existir capacidade.
 *
 * O desempate é determinístico (tipo, especificidade, atualização mais
 * recente) porque véspera de data comemorativa não pode depender da ordem em
 * que alguém cadastrou as regras.
 */
export function resolveCapacity(
  rules: CapacityRuleLike[],
  query: CapacityQuery,
): EffectiveCapacity | null {
  const candidates = rules.filter((rule) => applies(rule, query));
  if (candidates.length === 0) return null;

  const winner = [...candidates].sort((left, right) => {
    const byKind = KIND_RANK[right.kind] - KIND_RANK[left.kind];
    if (byKind !== 0) return byKind;
    const bySpecificity = specificity(right) - specificity(left);
    if (bySpecificity !== 0) return bySpecificity;
    return (
      (right.updatedAt?.getTime() ?? 0) - (left.updatedAt?.getTime() ?? 0)
    );
  })[0];

  return {
    ruleId: winner.id,
    blocked: winner.kind === 'blackout',
    capacity: winner.kind === 'blackout' ? 0 : winner.capacity,
    cutoffMinutes: winner.cutoffMinutes,
    zoneId: winner.zoneId,
  };
}
