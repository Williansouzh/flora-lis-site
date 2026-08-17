import { ApiProperty } from '@nestjs/swagger';
import {
  PRICE_ADJUSTMENT_KINDS,
  PRICING_VERSION,
  type PriceAdjustmentKind,
} from '../../pricing/pricing.contracts';
import {
  DISCOUNT_TYPES,
  type DiscountType,
} from '../schemas/coupon.schema';

export class CouponValidationCouponDto {
  @ApiProperty()
  code: string;

  @ApiProperty({ enum: DISCOUNT_TYPES })
  type: DiscountType;

  @ApiProperty({ description: 'Percentual ou centavos, conforme o tipo.' })
  value: number;
}

export class CouponPriceAdjustmentDto {
  @ApiProperty({ enum: PRICE_ADJUSTMENT_KINDS })
  kind: PriceAdjustmentKind;

  @ApiProperty({ enum: ['merchandise', 'shipping'] })
  target: 'merchandise' | 'shipping';

  @ApiProperty({ description: 'Benefício concedido em centavos.' })
  amount: number;

  @ApiProperty()
  label: string;
}

export class CouponValidationResponseDto {
  @ApiProperty({ type: CouponValidationCouponDto })
  coupon: CouponValidationCouponDto;

  @ApiProperty({ enum: [PRICING_VERSION] })
  pricingVersion: typeof PRICING_VERSION;

  @ApiProperty({ type: [CouponPriceAdjustmentDto] })
  adjustments: CouponPriceAdjustmentDto[];

  @ApiProperty({ description: 'Compatibilidade: desconto de mercadoria em centavos.' })
  discountAmount: number;

  @ApiProperty({ description: 'Compatibilidade: indica benefício de frete grátis.' })
  freeShipping: boolean;
}
