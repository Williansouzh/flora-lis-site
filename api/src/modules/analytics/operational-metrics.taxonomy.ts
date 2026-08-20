/**
 * Taxonomia das projections operacionais (D-025).
 *
 * Regras que valem para todas:
 *  - **contadores são fatos aditivos**; taxa nenhuma é guardada. Percentual e
 *    razão são calculados na leitura, para que um contador recalculado nunca
 *    contradiga uma taxa gravada em outro dia;
 *  - o bucket é o **dia local da loja** (America/Sao_Paulo), porque é o dia em
 *    que a florista trabalhou — não o dia UTC;
 *  - **sem PII**: nenhuma projection guarda cliente, endereço ou contato. A
 *    dimensão é sempre categórica (motivo da perda, método de entrega).
 */
export const OPERATIONAL_METRICS = [
  'promise',
  'waste',
  'margin',
  'assembly',
  'delivery',
] as const;
export type OperationalMetric = (typeof OPERATIONAL_METRICS)[number];

/** Contadores válidos por métrica — o que não está aqui não é gravado. */
export const METRIC_COUNTERS: Record<OperationalMetric, readonly string[]> = {
  promise: ['quoted', 'accepted', 'expired', 'onTime', 'late'],
  waste: ['records', 'quantity', 'costCents'],
  margin: ['orders', 'revenueCents', 'materialCostCents', 'wasteCostCents'],
  assembly: [
    'planned',
    'allocated',
    'started',
    'ready',
    'blocked',
    'cancelled',
  ],
  delivery: ['scheduled', 'dispatched', 'delivered', 'failed'],
};

export const METRIC_LABELS: Record<OperationalMetric, string> = {
  promise: 'Promessa de entrega',
  waste: 'Perdas de material',
  margin: 'Margem real',
  assembly: 'Montagem',
  delivery: 'Entrega',
};

/** O que a dimensão significa em cada métrica. `''` é o total da loja. */
export const METRIC_DIMENSIONS: Record<OperationalMetric, string> = {
  promise: 'Método (entrega ou retirada)',
  waste: 'Causa da perda',
  margin: 'Total da loja',
  assembly: 'Total da loja',
  delivery: 'Total da loja',
};

export type Counters = Record<string, number>;

/** Descarta o que não pertence à métrica: projection não inventa contador. */
export function sanitizeCounters(
  metric: OperationalMetric,
  counters: Counters,
): Counters {
  const allowed = METRIC_COUNTERS[metric];
  const clean: Counters = {};
  for (const [name, value] of Object.entries(counters)) {
    if (!allowed.includes(name)) continue;
    if (!Number.isFinite(value) || value === 0) continue;
    clean[name] = value;
  }
  return clean;
}

/**
 * Taxas derivadas na leitura. Cada uma existe porque responde a uma pergunta
 * que a loja faz — e nenhuma é gravada.
 */
export function ratesOf(
  metric: OperationalMetric,
  totals: Counters,
): Record<string, number | null> {
  const ratio = (numerator: number, denominator: number) =>
    denominator > 0 ? Number((numerator / denominator).toFixed(4)) : null;

  if (metric === 'promise') {
    const decided = (totals.onTime ?? 0) + (totals.late ?? 0);
    return {
      acceptanceRate: ratio(totals.accepted ?? 0, totals.quoted ?? 0),
      onTimeRate: ratio(totals.onTime ?? 0, decided),
    };
  }
  if (metric === 'margin') {
    const revenue = totals.revenueCents ?? 0;
    const cost = (totals.materialCostCents ?? 0) + (totals.wasteCostCents ?? 0);
    return {
      grossMarginCents: revenue - cost,
      marginRate: ratio(revenue - cost, revenue),
      averageTicketCents:
        (totals.orders ?? 0) > 0
          ? Math.round(revenue / (totals.orders ?? 1))
          : null,
    };
  }
  if (metric === 'waste') {
    return {
      averageCostCents:
        (totals.records ?? 0) > 0
          ? Math.round((totals.costCents ?? 0) / (totals.records ?? 1))
          : null,
    };
  }
  if (metric === 'assembly') {
    return {
      blockRate: ratio(totals.blocked ?? 0, totals.planned ?? 0),
      completionRate: ratio(totals.ready ?? 0, totals.planned ?? 0),
    };
  }
  return {
    failureRate: ratio(
      totals.failed ?? 0,
      (totals.delivered ?? 0) + (totals.failed ?? 0),
    ),
  };
}

/** Dia local da loja em YYYY-MM-DD — o dia em que a bancada trabalhou. */
export function storeDate(at: Date): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Sao_Paulo',
  }).format(at);
}
