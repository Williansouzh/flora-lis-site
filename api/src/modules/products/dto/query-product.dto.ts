import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsBooleanString,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  Min,
} from 'class-validator';
import { PRODUCT_CATEGORIES, ProductCategory } from '../schemas/product.schema';

/** Filtros da listagem pública/admin de produtos. */
export class QueryProductDto {
  @ApiPropertyOptional({ enum: PRODUCT_CATEGORIES })
  @IsOptional()
  @IsEnum(PRODUCT_CATEGORIES)
  category?: ProductCategory;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  search?: string;

  @ApiPropertyOptional({ description: 'Quando "true", retorna só produtos ativos.' })
  @IsOptional()
  @IsBooleanString()
  @Transform(({ value }) => value)
  onlyActive?: string;

  @ApiPropertyOptional({ description: 'Quando "true", retorna só destaques.' })
  @IsOptional()
  @IsBooleanString()
  onlyFeatured?: string;

  @ApiPropertyOptional({ description: 'Página da listagem paginada.', default: 1 })
  @IsOptional()
  @Transform(({ value }) => (value == null ? value : Number(value)))
  @IsInt()
  @Min(1)
  page?: number;

  @ApiPropertyOptional({ description: 'Itens por página.', default: 20 })
  @IsOptional()
  @Transform(({ value }) => (value == null ? value : Number(value)))
  @IsInt()
  @Min(1)
  limit?: number;

  @ApiPropertyOptional({ description: 'Preço mínimo em centavos.' })
  @IsOptional()
  @Transform(({ value }) => (value == null ? value : Number(value)))
  @IsInt()
  @Min(0)
  minPrice?: number;

  @ApiPropertyOptional({ description: 'Preço máximo em centavos.' })
  @IsOptional()
  @Transform(({ value }) => (value == null ? value : Number(value)))
  @IsInt()
  @Min(0)
  maxPrice?: number;
}
