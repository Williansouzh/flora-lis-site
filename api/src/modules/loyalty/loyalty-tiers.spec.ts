import { DEFAULT_TIERS, resolveTier } from './loyalty-tiers';

describe('resolveTier', () => {
  it('cliente novo ainda não tem nível', () => {
    const result = resolveTier(DEFAULT_TIERS, {
      ordersCount: 0,
      flowerKinds: 0,
      totalSpent: 0,
    });
    expect(result.current).toBeNull();
    expect(result.next?.key).toBe('semente');
  });

  it('a primeira compra vira Semente', () => {
    const result = resolveTier(DEFAULT_TIERS, {
      ordersCount: 1,
      flowerKinds: 1,
      totalSpent: 12_000,
    });
    expect(result.current?.key).toBe('semente');
    expect(result.next?.key).toBe('broto');
  });

  it('requisitos são conjuntivos — volume sem variedade não sobe', () => {
    const result = resolveTier(DEFAULT_TIERS, {
      ordersCount: 30,
      flowerKinds: 1,
      totalSpent: 1_000_000,
    });
    expect(result.current?.key).toBe('broto');
    expect(result.missing.flowerKinds).toBe(2);
    expect(result.missing.orders).toBe(0);
  });

  it('o progresso mostrado é o do requisito mais atrasado', () => {
    const result = resolveTier(DEFAULT_TIERS, {
      ordersCount: 5,
      flowerKinds: 3,
      totalSpent: 5_000,
    });
    // Faltam pedidos/categorias 0%, mas só 10% do valor gasto do próximo nível.
    expect(result.current?.key).toBe('broto');
    expect(result.progress).toBeCloseTo(0.1);
  });

  it('no topo, não há próximo nível', () => {
    const result = resolveTier(DEFAULT_TIERS, {
      ordersCount: 40,
      flowerKinds: 8,
      totalSpent: 900_000,
    });
    expect(result.current?.key).toBe('jardim_eterno');
    expect(result.next).toBeNull();
    expect(result.progress).toBe(1);
  });

  it('programa sem níveis não quebra', () => {
    const result = resolveTier([], {
      ordersCount: 3,
      flowerKinds: 2,
      totalSpent: 10_000,
    });
    expect(result.current).toBeNull();
    expect(result.next).toBeNull();
  });

  it('o topo é alcançável com o catálogo real de uma floricultura', () => {
    // 6 categorias distintas é o teto plausível; o nível máximo não pode
    // exigir mais do que a loja consegue oferecer.
    const maxKinds = Math.max(...DEFAULT_TIERS.map((t) => t.minFlowerKinds));
    expect(maxKinds).toBeLessThanOrEqual(6);
  });
});
