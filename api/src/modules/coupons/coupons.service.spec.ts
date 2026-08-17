import { BadRequestException } from '@nestjs/common';
import type { Model } from 'mongoose';
import { PricingService } from '../pricing/pricing.service';
import { CouponsService } from './coupons.service';
import type {
  CouponRedemptionDocument,
} from './schemas/coupon-redemption.schema';
import type { CouponDocument } from './schemas/coupon.schema';

const BASE_COUPON = {
  id: 'coupon-1',
  _id: '507f1f77bcf86cd799439011',
  code: 'FLORES10',
  type: 'percent',
  value: 10,
  minOrder: 0,
  maxUses: null,
  perCustomerLimit: null,
  usedCount: 0,
  expiresAt: null,
  targetEmail: '',
  isActive: true,
} as unknown as CouponDocument;

function build(coupon: CouponDocument | null = BASE_COUPON) {
  const model = {
    findOne: jest.fn().mockReturnValue({
      exec: jest.fn().mockResolvedValue(coupon),
    }),
  } as unknown as Model<CouponDocument>;
  const redemptions = {
    countDocuments: jest.fn().mockResolvedValue(0),
  } as unknown as Model<CouponRedemptionDocument>;
  return {
    service: new CouponsService(model, redemptions, new PricingService()),
    model,
    redemptions,
  };
}

describe('CouponsService pricing contract', () => {
  it('mantém campos legados e devolve adjustment explicável', async () => {
    const result = await build().service.validate(
      'flores10',
      999,
      'ana@example.com',
    );

    expect(result).toMatchObject({
      pricingVersion: 'price-quote/v1',
      discountAmount: 100,
      freeShipping: false,
      adjustments: [{
        source: 'coupon',
        sourceId: 'coupon-1',
        kind: 'percentage_discount',
        target: 'merchandise',
        amount: 100,
      }],
    });
  });

  it('limita cupom fixo ao subtotal e sinaliza frete grátis sem desconto de item', async () => {
    const fixed = build({
      ...BASE_COUPON, type: 'fixed', value: 2_000,
    } as CouponDocument);
    await expect(fixed.service.validate('FLORES10', 1_000)).resolves
      .toMatchObject({ discountAmount: 1_000, freeShipping: false });

    const shipping = build({
      ...BASE_COUPON, type: 'free_shipping', value: 0,
    } as CouponDocument);
    await expect(shipping.service.validate('FLORES10', 1_000)).resolves
      .toMatchObject({
        discountAmount: 0,
        freeShipping: true,
        adjustments: [{ kind: 'free_shipping', target: 'shipping', amount: 0 }],
      });
  });

  it('recusa subtotal inválido, cupom expirado, esgotado e mínimo não atingido', async () => {
    await expect(build().service.validate('FLORES10', Number.NaN))
      .rejects.toThrow('Subtotal inválido');
    await expect(build({
      ...BASE_COUPON, expiresAt: new Date('2020-01-01'),
    } as CouponDocument).service.validate('FLORES10', 1_000))
      .rejects.toThrow('Cupom expirado');
    await expect(build({
      ...BASE_COUPON, maxUses: 1, usedCount: 1,
    } as CouponDocument).service.validate('FLORES10', 1_000))
      .rejects.toThrow('Cupom esgotado');
    await expect(build({
      ...BASE_COUPON, minOrder: 1_001,
    } as CouponDocument).service.validate('FLORES10', 1_000))
      .rejects.toBeInstanceOf(BadRequestException);
  });

  it('preserva limite por cliente antes de calcular adjustments', async () => {
    const { service, redemptions } = build({
      ...BASE_COUPON, perCustomerLimit: 1,
    } as CouponDocument);
    (redemptions.countDocuments as jest.Mock).mockResolvedValue(1);

    await expect(service.validate('FLORES10', 1_000, 'ANA@example.com'))
      .rejects.toThrow('Você já usou este cupom');
    expect(redemptions.countDocuments).toHaveBeenCalledWith({
      couponId: BASE_COUPON._id,
      email: 'ana@example.com',
    });
  });
});
