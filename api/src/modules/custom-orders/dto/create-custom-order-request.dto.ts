import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  ArrayMaxSize,
  IsArray,
  IsEmail,
  IsIn,
  IsISO8601,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
} from 'class-validator';
import {
  CUSTOM_ORDER_BUDGET_RANGES,
  CUSTOM_ORDER_COLOR_PALETTES,
  CUSTOM_ORDER_CONTAINERS,
  CUSTOM_ORDER_FLOWER_PREFERENCES,
  CUSTOM_ORDER_OCCASIONS,
  CUSTOM_ORDER_SIZES,
  CustomOrderBudgetRange,
  CustomOrderColorPalette,
  CustomOrderContainer,
  CustomOrderFlowerPreference,
  CustomOrderOccasion,
  CustomOrderSize,
} from '../schemas/custom-order-request.schema';

export class CreateCustomOrderRequestDto {
  @ApiProperty()
  @IsString()
  @MinLength(2)
  @MaxLength(80)
  customerName: string;

  @ApiProperty()
  @IsString()
  @MinLength(8)
  @MaxLength(20)
  customerPhone: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsEmail({}, { message: 'E-mail inválido.' })
  customerEmail?: string;

  @ApiPropertyOptional({ enum: CUSTOM_ORDER_OCCASIONS })
  @IsOptional()
  @IsIn(CUSTOM_ORDER_OCCASIONS)
  occasion?: CustomOrderOccasion;

  @ApiProperty({ enum: CUSTOM_ORDER_CONTAINERS })
  @IsIn(CUSTOM_ORDER_CONTAINERS)
  containerType: CustomOrderContainer;

  @ApiProperty({ enum: CUSTOM_ORDER_SIZES })
  @IsIn(CUSTOM_ORDER_SIZES)
  size: CustomOrderSize;

  @ApiPropertyOptional({ enum: CUSTOM_ORDER_COLOR_PALETTES, isArray: true })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(CUSTOM_ORDER_COLOR_PALETTES.length)
  @IsIn(CUSTOM_ORDER_COLOR_PALETTES, { each: true })
  colorPalette?: CustomOrderColorPalette[];

  @ApiPropertyOptional({ enum: CUSTOM_ORDER_FLOWER_PREFERENCES, isArray: true })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(CUSTOM_ORDER_FLOWER_PREFERENCES.length)
  @IsIn(CUSTOM_ORDER_FLOWER_PREFERENCES, { each: true })
  flowerPreferences?: CustomOrderFlowerPreference[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(80)
  ribbon?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(300)
  cardMessage?: string;

  @ApiPropertyOptional({ enum: CUSTOM_ORDER_BUDGET_RANGES })
  @IsOptional()
  @IsIn(CUSTOM_ORDER_BUDGET_RANGES)
  budgetRange?: CustomOrderBudgetRange;

  @ApiPropertyOptional({ description: 'Data desejada (ISO 8601).' })
  @IsOptional()
  @IsISO8601()
  desiredDate?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(500)
  notes?: string;
}
