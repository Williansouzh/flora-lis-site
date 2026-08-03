import { createTestDataFactory } from './test-data.factory';

describe('factories determinísticas C0', () => {
  it('reproduz IDs, datas e payloads com a mesma seed e clock', () => {
    const clock = new Date('2026-08-01T15:30:00.000Z');
    const left = createTestDataFactory({ seed: 42, now: clock });
    const right = createTestDataFactory({ seed: 42, now: clock });

    expect([
      left.tenant(), left.adminUser(), left.product(), left.stockLot(),
      left.order(), left.payment(), left.webhookEvent(),
    ]).toEqual([
      right.tenant(), right.adminUser(), right.product(), right.stockLot(),
      right.order(), right.payment(), right.webhookEvent(),
    ]);
  });

  it('permite overrides sem perder defaults válidos', () => {
    const factory = createTestDataFactory();
    expect(factory.product({ stock: 2, price: 8100 })).toEqual(
      expect.objectContaining({
        stock: 2,
        price: 8100,
        isActive: true,
        images: ['/img.png'],
      }),
    );
    expect(factory.order({ customerName: 'Ana' })).toEqual(
      expect.objectContaining({
        customerName: 'Ana',
        items: [expect.objectContaining({ quantity: 1 })],
      }),
    );
  });
});
