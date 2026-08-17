import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { LoyaltyModule } from '../loyalty/loyalty.module';
import { PricingModule } from '../pricing/pricing.module';
import { Coupon, CouponSchema } from './schemas/coupon.schema';
import {
  CouponRedemption,
  CouponRedemptionSchema,
} from './schemas/coupon-redemption.schema';
import { CouponAutomationService } from './coupon-automation.service';
import { CouponsController } from './coupons.controller';
import { CouponsService } from './coupons.service';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: Coupon.name, schema: CouponSchema },
      { name: CouponRedemption.name, schema: CouponRedemptionSchema },
    ]),
    LoyaltyModule,
    PricingModule,
  ],
  controllers: [CouponsController],
  providers: [CouponsService, CouponAutomationService],
  exports: [CouponsService, CouponAutomationService],
})
export class CouponsModule {}
