import { planFefo, sortForFefo, type AllocatableLot } from './stock-fefo.planner';

function lot(overrides: Partial<AllocatableLot> & { id: string }): AllocatableLot {
  return {
    quantity: 10,
    version: 0,
    expiresAt: null,
    createdAt: new Date('2026-08-01T00:00:00.000Z'),
    unitCost: null,
    ...overrides,
  };
}

describe('planner FEFO', () => {
  it('consome primeiro o que vence antes', () => {
    const plan = planFefo(
      [
        lot({ id: 'depois', quantity: 5, expiresAt: new Date('2026-09-10') }),
        lot({ id: 'antes', quantity: 5, expiresAt: new Date('2026-09-01') }),
      ],
      3,
    );

    expect(plan.allocations).toEqual([
      expect.objectContaining({ lotId: 'antes', quantity: 3 }),
    ]);
    expect(plan.shortfall).toBe(0);
  });

  it('deixa o lote sem validade por último', () => {
    const ordered = sortForFefo([
      lot({ id: 'sem-validade' }),
      lot({ id: 'com-validade', expiresAt: new Date('2026-12-01') }),
    ]);

    expect(ordered.map((entry) => entry.id)).toEqual([
      'com-validade',
      'sem-validade',
    ]);
  });

  it('empate de validade sai pelo lote mais antigo', () => {
    const expiresAt = new Date('2026-09-01');
    const ordered = sortForFefo([
      lot({ id: 'novo', expiresAt, createdAt: new Date('2026-08-10') }),
      lot({ id: 'velho', expiresAt, createdAt: new Date('2026-08-01') }),
    ]);

    expect(ordered.map((entry) => entry.id)).toEqual(['velho', 'novo']);
  });

  it('atravessa lotes até completar a quantidade', () => {
    const plan = planFefo(
      [
        lot({ id: 'a', quantity: 2, expiresAt: new Date('2026-09-01') }),
        lot({ id: 'b', quantity: 4, expiresAt: new Date('2026-09-05') }),
        lot({ id: 'c', quantity: 9, expiresAt: new Date('2026-09-09') }),
      ],
      5,
    );

    expect(plan.allocations).toEqual([
      expect.objectContaining({ lotId: 'a', quantity: 2 }),
      expect.objectContaining({ lotId: 'b', quantity: 3 }),
    ]);
  });

  it('proíbe alocação parcial e devolve o que faltou', () => {
    const plan = planFefo([lot({ id: 'a', quantity: 2 })], 5);

    expect(plan.allocations).toEqual([]);
    expect(plan.shortfall).toBe(3);
  });

  it('ignora lote zerado e quantidade inválida', () => {
    expect(planFefo([lot({ id: 'vazio', quantity: 0 })], 1)).toEqual({
      allocations: [],
      shortfall: 1,
    });
    expect(planFefo([lot({ id: 'a' })], 0)).toEqual({
      allocations: [],
      shortfall: 0,
    });
    expect(planFefo([lot({ id: 'a' })], 1.5)).toEqual({
      allocations: [],
      shortfall: 0,
    });
  });

  it('carrega custo e validade do lote para a alocação', () => {
    const expiresAt = new Date('2026-09-01');
    const plan = planFefo(
      [lot({ id: 'a', quantity: 3, expiresAt, unitCost: 250, version: 4 })],
      2,
    );

    expect(plan.allocations[0]).toEqual({
      lotId: 'a',
      quantity: 2,
      version: 4,
      unitCost: 250,
      expiresAt,
    });
  });
});
