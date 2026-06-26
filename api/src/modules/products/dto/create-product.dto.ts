import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  Min,
  MinLength,
  ValidateIf,
} from 'class-validator';
import { PRODUCT_CATEGORIES, ProductCategory } from '../schemas/product.schema';

/**
 * Payload de criação de produto. Preços em CENTAVOS (inteiros).
 */
export class CreateProductDto {
  @ApiProperty({ example: 'Buquê Romance Eterno' })
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  name: string;

  @ApiPropertyOptional({ example: 'buque-romance-eterno' })
  @IsOptional()
  @Matches(/^[a-z0-9-]*$/, { message: 'Slug inválido.' })
  slug?: string;

  @ApiProperty()
  @IsString()
  @MinLength(10)
  @MaxLength(200)
  shortDescription: string;

  @ApiProperty()
  @IsString()
  @MinLength(10)
  description: string;

  @ApiProperty({ enum: PRODUCT_CATEGORIES })
  @IsEnum(PRODUCT_CATEGORIES)
  category: ProductCategory;

  @ApiProperty({ description: 'Preço em centavos', example: 18900 })
  @IsInt()
  @Min(1)
  price: number;

  @ApiPropertyOptional({ description: 'Preço promocional em centavos', example: 15900 })
  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @IsInt()
  @Min(1)
  discountPrice?: number | null;

  @ApiProperty({ type: [String], example: ['/images/products/romance-eterno.png'] })
  @IsArray()
  @ArrayMinSize(1)
  @IsString({ each: true })
  images: string[];

  @ApiProperty({ example: 12 })
  @IsInt()
  @Min(0)
  stock: number;

  @ApiPropertyOptional({ description: 'Limite p/ alerta de estoque baixo', default: 3 })
  @IsOptional()
  @IsInt()
  @Min(0)
  lowStockThreshold?: number;

  @ApiPropertyOptional({ description: 'Custo unitário em centavos', example: 9000 })
  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @IsInt()
  @Min(0)
  cost?: number | null;

  @ApiProperty({ default: true })
  @IsBoolean()
  isActive: boolean;

  @ApiProperty({ default: false })
  @IsBoolean()
  isFeatured: boolean;
}
