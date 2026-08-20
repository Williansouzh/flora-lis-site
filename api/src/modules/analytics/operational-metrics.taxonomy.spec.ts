import {
  METRIC_COUNTERS,
  ratesOf,
  sanitizeCounters,
  storeDate,
} from './operational-metrics.taxonomy';

describe('taxonomia das projections', () => {
  it('descarta contador que não pertence à métrica', () => {
    expect(
      sanitizeCounters('waste', { records: 2, revenueCents: 100, quantity: 5 }),
    ).toEqual({ records: 2, quantity: 5 });
  });

  it('zero e valor inválido não viram contador', () => {
    expect(
      sanitizeCounters('margin', {
        orders: 0,
        revenueCents: Number.NaN,
        materialCostCents: 700,
      }),
    ).toEqual({ materialCostCents: 700 });
  });

  it('margem é receita menos material e perda', () => {
    const rates = ratesOf('margin', {
      orders: 4,
      revenueCents: 100_000,
      materialCostCents: 30_000,
      wasteCostCents: 5_000,
    });

    expect(rates.grossMarginCents).toBe(65_000);
    expect(rates.marginRate).toBe(0.65);
    expect(rates.averageTicketCents).toBe(25_000);
  });

  it('pontualidade considera só o que foi entregue', () => {
    const rates = ratesOf('promise', {
      quoted: 10,
      accepted: 4,
      onTime: 3,
      late: 1,
    });

    expect(rates.acceptanceRate).toBe(0.4);
    expect(rates.onTimeRate).toBe(0.75);
  });

  it('sem denominador a taxa é nula, nunca zero', () => {
    expect(ratesOf('promise', {}).acceptanceRate).toBeNull();
    expect(ratesOf('delivery', {}).failureRate).toBeNull();
    expect(ratesOf('margin', {}).averageTicketCents).toBeNull();
  });

  it('o dia é o da loja, não o UTC', () => {
    // 02:30 UTC de 11/03 ainda é 10/03 em São Paulo — o dia em que a
    // florista trabalhou.
    expect(storeDate(new Date('2026-03-11T02:30:00.000Z'))).toBe('2026-03-10');
    expect(storeDate(new Date('2026-03-11T03:30:00.000Z'))).toBe('2026-03-11');
  });

  it('nenhuma métrica declara contador duplicado', () => {
    for (const counters of Object.values(METRIC_COUNTERS)) {
      expect(new Set(counters).size).toBe(counters.length);
    }
  });
});
