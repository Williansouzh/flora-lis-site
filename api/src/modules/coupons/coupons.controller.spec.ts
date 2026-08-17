import { CouponsController } from './coupons.controller';
import type { CouponsService } from './coupons.service';

describe('CouponsController pricing compatibility', () => {
  it('estende validate sem remover os campos legados', async () => {
    const service = {
      validate: jest.fn().mockResolvedValue({
        coupon: { code: 'FLORES10', type: 'percent', value: 10 },
        pricingVersion: 'price-quote/v1',
        discountAmount: 1_000,
        freeShipping: false,
        adjustments: [{
          id: 'promotion:coupon:coupon-1',
          source: 'coupon',
          sourceId: 'coupon-1',
          label: 'Cupom FLORES10',
          kind: 'percentage_discount',
          target: 'merchandise',
          amount: 1_000,
          priority: 100,
          lineId: null,
        }],
      }),
    } as unknown as CouponsService;

    const result = await new CouponsController(service).validate(
      'FLORES10',
      '10000',
      'ana@example.com',
    );

    expect(service.validate).toHaveBeenCalledWith(
      'FLORES10',
      10_000,
      'ana@example.com',
    );
    expect(result).toEqual({
      coupon: { code: 'FLORES10', type: 'percent', value: 10 },
      pricingVersion: 'price-quote/v1',
      adjustments: [{
        kind: 'percentage_discount',
        target: 'merchandise',
        amount: 1_000,
        label: 'Cupom FLORES10',
      }],
      discountAmount: 1_000,
      freeShipping: false,
    });
  });
});
