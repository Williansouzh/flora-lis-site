import {
  evaluateAvailability,
  type MaterialRequirement,
  type MaterialSupply,
} from './availability.evaluator';

function requirement(
  overrides: Partial<MaterialRequirement> & { inventoryItemId: string },
): MaterialRequirement {
  return {
    quantityPerUnit: 1,
    required: true,
    flexibleGroup: null,
    ...overrides,
  };
}

function supply(
  inventoryItemId: string,
  available: number,
  usable = available,
): MaterialSupply {
  return { inventoryItemId, available, usable };
}

describe('evaluateAvailability', () => {
  it('variant simples com saldo suficiente é produzível', () => {
    const result = evaluateAvailability(
      [requirement({ inventoryItemId: 'rosa' })],
      [supply('rosa', 10)],
      3,
    );

    expect(result).toMatchObject({
      available: true,
      maxQuantity: 10,
      shortages: [],
      reasons: ['available'],
    });
  });

  it('receita composta limita pelo material mais escasso', () => {
    const result = evaluateAvailability(
      [
        requirement({ inventoryItemId: 'rosa', quantityPerUnit: 12 }),
        requirement({ inventoryItemId: 'vaso', quantityPerUnit: 1 }),
      ],
      [supply('rosa', 36), supply('vaso', 2)],
      2,
    );

    // 36 rosas dariam 3 buquês, mas só há 2 vasos.
    expect(result.maxQuantity).toBe(2);
    expect(result.available).toBe(true);
  });

  it('quantidade acima do possível acusa falta com o que tem', () => {
    const result = evaluateAvailability(
      [requirement({ inventoryItemId: 'rosa', quantityPerUnit: 12 })],
      [supply('rosa', 18)],
      2,
    );

    expect(result.available).toBe(false);
    expect(result.maxQuantity).toBe(1);
    expect(result.shortages).toEqual([
      { inventoryItemId: 'rosa', needed: 24, have: 18 },
    ]);
    expect(result.reasons).toContain('insufficient_material');
  });

  it('material sem nenhum saldo é falta, não escassez', () => {
    const result = evaluateAvailability(
      [requirement({ inventoryItemId: 'lirio' })],
      [],
      1,
    );

    expect(result.reasons).toContain('missing_material');
    expect(result.maxQuantity).toBe(0);
  });

  it('lote que vence antes da data derruba a disponibilidade', () => {
    const result = evaluateAvailability(
      [requirement({ inventoryItemId: 'rosa', quantityPerUnit: 6 })],
      // Saldo existe, mas os lotes válidos para a data cobrem menos.
      [supply('rosa', 30, 6)],
      2,
    );

    expect(result.available).toBe(false);
    expect(result.reasons).toContain('expired_lots');
    expect(result.maxQuantity).toBe(1);
  });

  it('a perda esperada entra na conta antes de responder', () => {
    // 10 hastes com 20% de perda = 12 por unidade.
    const result = evaluateAvailability(
      [requirement({ inventoryItemId: 'rosa', quantityPerUnit: 12 })],
      [supply('rosa', 12)],
      1,
    );

    expect(result.available).toBe(true);
    expect(result.maxQuantity).toBe(1);
  });

  it('linha opcional não bloqueia a produção', () => {
    const result = evaluateAvailability(
      [
        requirement({ inventoryItemId: 'rosa' }),
        requirement({ inventoryItemId: 'cartao', required: false }),
      ],
      [supply('rosa', 5)],
      1,
    );

    expect(result.available).toBe(true);
  });

  it('grupo flexível se satisfaz com uma alternativa', () => {
    const result = evaluateAvailability(
      [
        requirement({ inventoryItemId: 'rosa', flexibleGroup: 'flor', quantityPerUnit: 10 }),
        requirement({ inventoryItemId: 'lirio', flexibleGroup: 'flor', quantityPerUnit: 10 }),
      ],
      [supply('rosa', 0), supply('lirio', 20)],
      2,
    );

    expect(result.available).toBe(true);
    expect(result.maxQuantity).toBe(2);
  });

  it('grupo flexível sem nenhuma alternativa suficiente acusa falta', () => {
    const result = evaluateAvailability(
      [
        requirement({ inventoryItemId: 'rosa', flexibleGroup: 'flor', quantityPerUnit: 10 }),
        requirement({ inventoryItemId: 'lirio', flexibleGroup: 'flor', quantityPerUnit: 10 }),
      ],
      [supply('rosa', 5), supply('lirio', 5)],
      1,
    );

    expect(result.available).toBe(false);
    expect(result.shortages).toHaveLength(1);
  });

  it('receita vazia não é disponibilidade infinita', () => {
    const result = evaluateAvailability([], [], 1);

    expect(result).toMatchObject({
      available: false,
      maxQuantity: 0,
      reasons: ['no_requirements'],
    });
  });

  it('saldo negativo na projection é tratado como zero', () => {
    const result = evaluateAvailability(
      [requirement({ inventoryItemId: 'rosa' })],
      [supply('rosa', -5, -5)],
      1,
    );

    expect(result.maxQuantity).toBe(0);
    expect(result.available).toBe(false);
  });
});
