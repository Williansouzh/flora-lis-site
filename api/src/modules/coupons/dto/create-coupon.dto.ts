import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsEnum,
  IsInt,
  IsISO8601,
  IsOptional,
  IsString,
  Max,
  Min,
  MinLength,
} from 'class-validator';
import type { DiscountType } from '../schemas/coupon.schema';

export class CreateCouponDto {
  @ApiProperty({ example: 'FLORES10' })
  @IsString()
  @MinLength(3)
  code: string;

  @ApiProperty({ enum: ['percent', 'fixed'] })
  @IsEnum(['percent', 'fixed'])
  type: DiscountType;

  @ApiProperty({ description: 'Para percent: 1–100. Para fixed: centavos.' })
  @IsInt()
  @Min(1)
  value: number;

  @ApiPropertyOptional({ description: 'Valor mínimo do pedido em centavos.' })
  @IsOptional()
  @IsInt()
  @Min(0)
  minOrder?: number;

  @ApiPropertyOptional({ description: 'Máximo de usos. null = ilimitado.' })
  @IsOptional()
  @IsInt()
  @Min(1)
  maxUses?: number | null;

  @ApiPropertyOptional({ description: 'Data de expiração ISO 8601.' })
  @IsOptional()
  @IsISO8601()
  expiresAt?: string | null;
}

export class UpdateCouponDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(100)
  value?: number;

  @ApiPropertyOptional()
  @IsOptional()
  isActive?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(0)
  minOrder?: number;

  @ApiPropertyOptional()
  @IsOptional()
  maxUses?: number | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsISO8601()
  expiresAt?: string | null;
}
