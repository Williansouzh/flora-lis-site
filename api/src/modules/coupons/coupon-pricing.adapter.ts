import type { PromotionPolicy } from '../pricing/pricing.contracts';
import type { CouponDocument } from './schemas/coupon.schema';

/** Adapta o Coupon persistido à política fechada do pricing v1. */
export function couponPromotionPolicy(
  coupon: CouponDocument,
): PromotionPolicy {
  const action: PromotionPolicy['action'] = coupon.type === 'percent'
    ? { type: 'percentage_discount', basisPoints: coupon.value * 100 }
    : coupon.type === 'fixed'
      ? { type: 'fixed_discount', amount: coupon.value }
      : { type: 'free_shipping' };

  return {
    id: `coupon:${coupon.id as string}`,
    source: 'coupon',
    sourceId: coupon.id as string,
    label: `Cupom ${coupon.code}`,
    priority: 100,
    // O checkout aceita um cupom por vez. Promoções de catálogo continuam
    // combináveis porque são parte do preço-base, não outra PromotionPolicy.
    combinability: 'stackable',
    conditions: coupon.minOrder > 0
      ? [{ type: 'minimum_merchandise_total', amount: coupon.minOrder }]
      : [],
    action,
  };
}
