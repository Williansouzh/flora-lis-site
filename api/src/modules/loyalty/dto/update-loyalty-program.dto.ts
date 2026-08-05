import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';
import {
  COUPON_STACKING_MODES,
  type CouponStackingMode,
} from '../schemas/loyalty-program.schema';

export class LoyaltyTierDto {
  @ApiProperty({ example: 'florista_vip' })
  @IsString()
  @MinLength(2)
  @MaxLength(40)
  key: string;

  @ApiProperty({ example: 'Florista VIP' })
  @IsString()
  @MinLength(2)
  @MaxLength(60)
  name: string;

  @ApiProperty()
  @IsInt()
  @Min(0)
  minOrders: number;

  @ApiProperty({ description: 'Categorias distintas já compradas.' })
  @IsInt()
  @Min(0)
  minFlowerKinds: number;

  @ApiProperty({ description: 'Total gasto acumulado, em centavos.' })
  @IsInt()
  @Min(0)
  minSpent: number;

  @ApiProperty({ description: 'Desconto automático do nível (0–50%).' })
  @IsInt()
  @Min(0)
  @Max(50)
  discountPercent: number;

  @ApiProperty()
  @IsBoolean()
  freeShipping: boolean;
}

export class CategoryCashbackDto {
  @ApiProperty()
  @IsString()
  @MinLength(1)
  categoryId: string;

  @ApiProperty()
  @IsInt()
  @Min(0)
  @Max(100)
  percent: number;
}

export class ReviewPointsDto {
  @ApiProperty() @IsInt() @Min(0) @Max(10_000) ratingOnly: number;
  @ApiProperty() @IsInt() @Min(0) @Max(10_000) withText: number;
  @ApiProperty() @IsInt() @Min(0) @Max(10_000) withLongText: number;
  @ApiProperty() @IsInt() @Min(0) @Max(10_000) withPhoto: number;
  @ApiProperty() @IsInt() @Min(0) @Max(10_000) withPhotoAndLongText: number;
  @ApiProperty() @IsInt() @Min(10) @Max(2000) longTextMinLength: number;
}

export class CouponAutomationDto {
  @ApiProperty({ description: '0 = lembrete de carrinho sem cupom.' })
  @IsInt() @Min(0) @Max(100)
  abandonedCartPercent: number;

  @ApiProperty() @IsInt() @Min(1) @Max(90) abandonedCartValidDays: number;

  @ApiProperty({ description: '0 = não reativa por cupom.' })
  @IsInt() @Min(0) @Max(100)
  winBackPercent: number;

  @ApiProperty() @IsInt() @Min(15) @Max(365) winBackAfterDays: number;
  @ApiProperty() @IsInt() @Min(1) @Max(90) winBackValidDays: number;

  @ApiProperty({ description: '0 = lembra a data sem cupom.' })
  @IsInt() @Min(0) @Max(100)
  occasionPercent: number;

  @ApiProperty() @IsInt() @Min(1) @Max(60) occasionReminderDays: number;
  @ApiProperty() @IsInt() @Min(1) @Max(90) occasionValidDays: number;
}

export class UpdateLoyaltyProgramDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  enabled?: boolean;

  @ApiPropertyOptional({
    description:
      'Exige aceite do titular antes de acumular. Manter ligado é o padrão ' +
      'seguro sob a LGPD — o programa registra histórico de ocasião.',
  })
  @IsOptional()
  @IsBoolean()
  requireOptIn?: boolean;

  @ApiPropertyOptional() @IsOptional() @IsInt() @Min(0) @Max(100)
  pointsPerBrl?: number;

  @ApiPropertyOptional({ description: 'Centavos por ponto no resgate.' })
  @IsOptional() @IsInt() @Min(0) @Max(100)
  pointCentsValue?: number;

  @ApiPropertyOptional() @IsOptional() @IsInt() @Min(0) @Max(1_000_000)
  pointsMinRedemption?: number;

  @ApiPropertyOptional({ description: 'Validade dos pontos em dias. 0 = nunca.' })
  @IsOptional() @IsInt() @Min(0) @Max(3650)
  pointsExpiryDays?: number;

  @ApiPropertyOptional({ type: ReviewPointsDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => ReviewPointsDto)
  reviewPoints?: ReviewPointsDto;

  @ApiPropertyOptional() @IsOptional() @IsInt() @Min(0) @Max(100_000)
  referralPoints?: number;

  @ApiPropertyOptional() @IsOptional() @IsInt() @Min(0) @Max(100)
  referralInviteePercent?: number;

  @ApiPropertyOptional() @IsOptional() @IsInt() @Min(0) @Max(100)
  cashbackPercent?: number;

  @ApiPropertyOptional({ type: [CategoryCashbackDto] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(50)
  @ValidateNested({ each: true })
  @Type(() => CategoryCashbackDto)
  cashbackByCategory?: CategoryCashbackDto[];

  @ApiPropertyOptional() @IsOptional() @IsInt() @Min(0) @Max(1_000_000)
  cashbackMinRedemption?: number;

  @ApiPropertyOptional({ description: 'Validade do cashback em dias. 0 = nunca.' })
  @IsOptional() @IsInt() @Min(0) @Max(3650)
  cashbackExpiryDays?: number;

  @ApiPropertyOptional({
    enum: COUPON_STACKING_MODES,
    description:
      'best_of: vale o maior entre cupom e nível. cumulative: soma os dois, ' +
      'ainda limitado por maxTotalDiscountPercent.',
  })
  @IsOptional()
  @IsEnum(COUPON_STACKING_MODES)
  couponStackingMode?: CouponStackingMode;

  @ApiPropertyOptional({ description: 'Teto de desconto sobre a mercadoria.' })
  @IsOptional() @IsInt() @Min(0) @Max(100)
  maxTotalDiscountPercent?: number;

  @ApiPropertyOptional({
    description:
      'Quanto do pedido pode ser pago com cashback. Abaixo de 100 para o ' +
      'total nunca cair a zero (Pix de R$ 0,00 é cobrança inválida).',
  })
  @IsOptional() @IsInt() @Min(1) @Max(100)
  maxCashbackPercentOfOrder?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  allowCashbackWithCoupon?: boolean;

  @ApiPropertyOptional({ type: CouponAutomationDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => CouponAutomationDto)
  automation?: CouponAutomationDto;

  @ApiPropertyOptional({ type: [LoyaltyTierDto] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(10)
  @ValidateNested({ each: true })
  @Type(() => LoyaltyTierDto)
  tiers?: LoyaltyTierDto[];
}
