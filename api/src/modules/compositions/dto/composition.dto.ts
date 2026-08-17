import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsEnum,
  IsInt,
  IsMongoId,
  IsNumber,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { PaginationQueryDto } from 'src/common/dto/pagination-query.dto';
import {
  INVENTORY_UNITS,
  InventoryUnit,
} from '../../inventory/schemas/inventory-item.schema';
import { VARIANT_ID_PATTERN } from '../../products/product-variants';

export class RecipeLineDto {
  @ApiProperty({ example: '507f1f77bcf86cd799439011' })
  @IsMongoId()
  inventoryItemId: string;

  @ApiProperty({ example: 12, minimum: Number.EPSILON })
  @IsNumber({ allowInfinity: false, allowNaN: false, maxDecimalPlaces: 3 })
  @Min(Number.EPSILON)
  quantity: number;

  @ApiProperty({ enum: INVENTORY_UNITS, example: 'stem' })
  @IsEnum(INVENTORY_UNITS)
  unit: InventoryUnit;

  @ApiPropertyOptional({ minimum: 0, maximum: 100, default: 0 })
  @IsOptional()
  @IsNumber({ allowInfinity: false, allowNaN: false, maxDecimalPlaces: 2 })
  @Min(0)
  @Max(100)
  expectedWastePercent?: number;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  required?: boolean;

  @ApiPropertyOptional({ maxLength: 40, nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(40)
  flexibleGroup?: string | null;
}

export class CreateCompositionDto {
  @ApiProperty({ example: 'var_111111111111111111111111' })
  @IsString()
  @Matches(VARIANT_ID_PATTERN, { message: 'ID de variação inválido.' })
  variantId: string;

  @ApiProperty({ type: [RecipeLineDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(100)
  @ValidateNested({ each: true })
  @Type(() => RecipeLineDto)
  lines: RecipeLineDto[];
}

export class UpdateCompositionDto {
  @ApiProperty({ minimum: 1, description: 'Revisão atual do template.' })
  @IsInt()
  @Min(1)
  expectedRevision: number;

  @ApiPropertyOptional({ type: [RecipeLineDto] })
  @IsOptional()
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(100)
  @ValidateNested({ each: true })
  @Type(() => RecipeLineDto)
  lines?: RecipeLineDto[];

  @ApiPropertyOptional({ description: 'Arquiva definitivamente o template.' })
  @IsOptional()
  @IsBoolean()
  archive?: boolean;
}

export class PublishCompositionDto {
  @ApiProperty({ minimum: 1, description: 'Revisão atual do template.' })
  @IsInt()
  @Min(1)
  expectedRevision: number;
}

export class QueryCompositionDto extends PaginationQueryDto {}
