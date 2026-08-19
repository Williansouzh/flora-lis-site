import { resolveCapacity, type CapacityRuleLike } from './delivery-capacity.resolver';

function rule(overrides: Partial<CapacityRuleLike> & { id: string }): CapacityRuleLike {
  return {
    kind: 'recurring',
    weekday: 0,
    date: null,
    window: null,
    zoneId: null,
    capacity: 10,
    cutoffMinutes: 0,
    isActive: true,
    ...overrides,
  };
}

// 2026-05-10 é um domingo (Dia das Mães).
const QUERY = {
  date: '2026-05-10',
  weekday: 0,
  window: 'manha' as const,
  zoneId: 'zona-1',
};

describe('resolveCapacity', () => {
  it('sem regra, a capacidade é ilimitada', () => {
    expect(resolveCapacity([], QUERY)).toBeNull();
  });

  it('regra recorrente do dia da semana vale', () => {
    const effective = resolveCapacity([rule({ id: 'a', capacity: 5 })], QUERY);
    expect(effective).toMatchObject({ ruleId: 'a', capacity: 5, blocked: false });
  });

  it('override de data vence a recorrente', () => {
    const effective = resolveCapacity(
      [
        rule({ id: 'recorrente', capacity: 5 }),
        rule({ id: 'data', kind: 'date', weekday: null, date: '2026-05-10', capacity: 30 }),
      ],
      QUERY,
    );
    expect(effective).toMatchObject({ ruleId: 'data', capacity: 30 });
  });

  it('blackout fecha a data mesmo com override de capacidade', () => {
    const effective = resolveCapacity(
      [
        rule({ id: 'data', kind: 'date', weekday: null, date: '2026-05-10', capacity: 30 }),
        rule({ id: 'blackout', kind: 'blackout', weekday: null, date: '2026-05-10' }),
      ],
      QUERY,
    );
    expect(effective).toMatchObject({ ruleId: 'blackout', blocked: true, capacity: 0 });
  });

  it('regra com janela vence a regra do dia inteiro', () => {
    const effective = resolveCapacity(
      [
        rule({ id: 'dia', capacity: 5 }),
        rule({ id: 'janela', window: 'manha', capacity: 2 }),
      ],
      QUERY,
    );
    expect(effective).toMatchObject({ ruleId: 'janela', capacity: 2 });
  });

  it('regra por zona vence a regra sem zona, na mesma especificidade', () => {
    const effective = resolveCapacity(
      [
        rule({ id: 'sem-zona', window: 'manha', capacity: 5 }),
        rule({ id: 'com-zona', window: 'manha', zoneId: 'zona-1', capacity: 1 }),
      ],
      QUERY,
    );
    expect(effective).toMatchObject({ ruleId: 'com-zona', capacity: 1 });
  });

  it('regra de outra zona, janela, dia ou data não se aplica', () => {
    expect(
      resolveCapacity([rule({ id: 'a', zoneId: 'zona-2' })], QUERY),
    ).toBeNull();
    expect(
      resolveCapacity([rule({ id: 'b', window: 'noite' })], QUERY),
    ).toBeNull();
    expect(resolveCapacity([rule({ id: 'c', weekday: 3 })], QUERY)).toBeNull();
    expect(
      resolveCapacity(
        [rule({ id: 'd', kind: 'date', weekday: null, date: '2026-05-11' })],
        QUERY,
      ),
    ).toBeNull();
  });

  it('regra desativada é ignorada', () => {
    expect(
      resolveCapacity([rule({ id: 'a', isActive: false })], QUERY),
    ).toBeNull();
  });

  it('empate de especificidade resolve pela atualização mais recente', () => {
    const effective = resolveCapacity(
      [
        rule({ id: 'antiga', capacity: 5, updatedAt: new Date('2026-01-01') }),
        rule({ id: 'nova', capacity: 8, updatedAt: new Date('2026-04-01') }),
      ],
      QUERY,
    );
    expect(effective).toMatchObject({ ruleId: 'nova', capacity: 8 });
  });
});
