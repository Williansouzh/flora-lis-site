import { couponPromotionPolicy } from './coupon-pricing.adapter';
import type { CouponDocument } from './schemas/coupon.schema';

describe('couponPromotionPolicy', () => {
  it.each([
    ['percent', 10, { type: 'percentage_discount', basisPoints: 1_000 }],
    ['fixed', 500, { type: 'fixed_discount', amount: 500 }],
    ['free_shipping', 0, { type: 'free_shipping' }],
  ] as const)('adapta ação fechada %s', (type, value, action) => {
    const coupon = {
      id: 'coupon-1', code: 'FLORES', type, value, minOrder: 2_000,
    } as CouponDocument;

    expect(couponPromotionPolicy(coupon)).toMatchObject({
      id: 'coupon:coupon-1',
      source: 'coupon',
      sourceId: 'coupon-1',
      combinability: 'stackable',
      conditions: [{ type: 'minimum_merchandise_total', amount: 2_000 }],
      action,
    });
  });
});
