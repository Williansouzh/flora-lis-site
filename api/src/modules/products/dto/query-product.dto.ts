import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsBooleanString,
  IsInt,
  IsOptional,
  IsString,
  Matches,
  Min,
} from 'class-validator';
import { PaginationQueryDto } from 'src/common/dto/pagination-query.dto';

/** Filtros da listagem pública/admin de produtos. */
export class QueryProductDto extends PaginationQueryDto {
  @ApiPropertyOptional({ description: 'Slug dinâmico ou enum legado.' })
  @IsOptional()
  @IsString()
  @Matches(/^[a-z0-9-]{1,60}$/)
  category?: string;

  @ApiPropertyOptional({ description: 'Slug de uma coleção visível.' })
  @IsOptional()
  @IsString()
  @Matches(/^[a-z0-9-]{1,60}$/)
  collection?: string;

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
