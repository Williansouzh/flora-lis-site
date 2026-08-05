import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  ArrayMaxSize,
  IsArray,
  IsEmail,
  IsEnum,
  IsInt,
  IsISO8601,
  IsOptional,
  IsString,
  Max,
  Min,
  MinLength,
} from 'class-validator';
import { DISCOUNT_TYPES, type DiscountType } from '../schemas/coupon.schema';

export class CreateCouponDto {
  @ApiProperty({ example: 'FLORES10' })
  @IsString()
  @MinLength(3)
  code: string;

  @ApiProperty({ enum: DISCOUNT_TYPES })
  @IsEnum(DISCOUNT_TYPES)
  type: DiscountType;

  @ApiProperty({
    description:
      'Para percent: 1–100. Para fixed: centavos. Ignorado em free_shipping.',
  })
  @IsInt()
  @Min(0)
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

  @ApiPropertyOptional({
    description:
      'Quantas vezes o MESMO cliente pode usar. null = sem limite individual.',
  })
  @IsOptional()
  @IsInt()
  @Min(1)
  perCustomerLimit?: number | null;

  @ApiPropertyOptional({
    description: 'Cupom pessoal: só vale para este e-mail.',
  })
  @IsOptional()
  @IsEmail()
  targetEmail?: string;

  @ApiPropertyOptional({
    type: [String],
    description: 'Categorias em que o cupom vale. Vazio = catálogo inteiro.',
  })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20)
  @IsString({ each: true })
  categories?: string[];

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
  perCustomerLimit?: number | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsISO8601()
  expiresAt?: string | null;
}
