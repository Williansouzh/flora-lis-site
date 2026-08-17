import {
  ApiProperty,
  ApiPropertyOptional,
  PartialType,
} from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsBoolean,
  IsBooleanString,
  IsEnum,
  IsInt,
  IsMongoId,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import { PaginationQueryDto } from 'src/common/dto/pagination-query.dto';
import {
  INVENTORY_ITEM_TYPES,
  INVENTORY_UNITS,
  InventoryItemType,
  InventoryUnit,
} from '../schemas/inventory-item.schema';

export class CreateInventoryItemDto {
  @ApiProperty({ example: 'ROSA-VERMELHA' })
  @IsString()
  @MinLength(1)
  @MaxLength(40)
  @Matches(/^[A-Za-z0-9._-]+$/, { message: 'Código de inventário inválido.' })
  code: string;

  @ApiProperty({ example: 'Rosa vermelha' })
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  name: string;

  @ApiProperty({ enum: INVENTORY_ITEM_TYPES, example: 'material' })
  @IsEnum(INVENTORY_ITEM_TYPES)
  type: InventoryItemType;

  @ApiProperty({ enum: INVENTORY_UNITS, example: 'stem' })
  @IsEnum(INVENTORY_UNITS)
  unit: InventoryUnit;

  @ApiPropertyOptional({ description: 'Padrão: true.' })
  @IsOptional()
  @IsBoolean()
  lotTracked?: boolean;

  @ApiPropertyOptional({
    type: Number,
    nullable: true,
    minimum: 0,
    maximum: 3650,
    example: 7,
  })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(3650)
  defaultShelfLifeDays?: number | null;

  @ApiPropertyOptional({ description: 'Padrão: true.' })
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class UpdateInventoryItemDto extends PartialType(
  CreateInventoryItemDto,
) {}

export class QueryInventoryItemDto extends PaginationQueryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  search?: string;

  @ApiPropertyOptional({ enum: INVENTORY_ITEM_TYPES })
  @IsOptional()
  @IsEnum(INVENTORY_ITEM_TYPES)
  type?: InventoryItemType;

  @ApiPropertyOptional({ enum: INVENTORY_UNITS })
  @IsOptional()
  @IsEnum(INVENTORY_UNITS)
  unit?: InventoryUnit;

  @ApiPropertyOptional({ description: 'Quando "true", retorna somente ativos.' })
  @IsOptional()
  @IsBooleanString()
  @Transform(({ value }) => value)
  onlyActive?: string;
}

export class LinkVariantInventoryDto {
  @ApiProperty({ example: '507f1f77bcf86cd799439011' })
  @IsMongoId()
  inventoryItemId: string;
}
