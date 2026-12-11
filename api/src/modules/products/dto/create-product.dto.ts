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
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  Min,
  MinLength,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import {
  PRODUCT_CATEGORIES,
  ProductCategory,
  VARIANT_INVENTORY_POLICIES,
  VariantInventoryPolicy,
} from '../schemas/product.schema';
import { VARIANT_ID_PATTERN } from '../product-variants';

export class ProductVariantDto {
  @ApiPropertyOptional({ example: 'var_a1b2c3d4e5f60718293a4b5c' })
  @IsOptional()
  @IsString()
  @Matches(VARIANT_ID_PATTERN, { message: 'ID de variação inválido.' })
  id?: string;

  @ApiPropertyOptional({ example: 'BUQ-001-M' })
  @IsOptional()
  @IsString()
  @MaxLength(40)
  @Matches(/^[A-Za-z0-9._-]*$/, { message: 'SKU da variação inválido.' })
  sku?: string;

  @ApiProperty({ example: 'M' })
  @IsString()
  @MinLength(1)
  @MaxLength(40)
  label: string;

  @ApiProperty({ description: 'Preço FINAL da variação em centavos', example: 21900 })
  @IsInt()
  @Min(1)
  price: number;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

  @ApiPropertyOptional({
    enum: VARIANT_INVENTORY_POLICIES,
    default: 'shared_product',
  })
  @IsOptional()
  @IsEnum(VARIANT_INVENTORY_POLICIES)
  inventoryPolicy?: VariantInventoryPolicy;
}

/**
 * Payload de criação de produto. Preços em CENTAVOS (inteiros).
 */
export class CreateProductDto {
  @ApiPropertyOptional({ example: 'BUQ-001' })
  @IsOptional()
  @IsString()
  @MaxLength(40)
  @Matches(/^[A-Za-z0-9._-]*$/, { message: 'SKU inválido.' })
  sku?: string;

  @ApiPropertyOptional({ example: '7891234567895' })
  @IsOptional()
  @IsString()
  @Matches(/^(?:\d{8,14})?$/, { message: 'Código de barras deve ter de 8 a 14 dígitos.' })
  barcode?: string;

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

  @ApiPropertyOptional({
    type: [String],
    description: 'IDs das categorias dinâmicas. O enum legado segue obrigatório.',
  })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(8)
  @IsMongoId({ each: true })
  categoryIds?: string[];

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

  @ApiPropertyOptional({
    type: [ProductVariantDto],
    description: 'Variações (tamanho/cor). Vazio = sem variação.',
  })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(12)
  @ValidateNested({ each: true })
  @Type(() => ProductVariantDto)
  variants?: ProductVariantDto[];

  @ApiPropertyOptional() @IsOptional() @IsString() @Matches(/^(?:\d{8})?$/, { message: 'NCM deve ter 8 dígitos.' }) ncm?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @Matches(/^(?:\d{7})?$/, { message: 'CEST deve ter 7 dígitos.' }) cest?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @Matches(/^[0-8]?$/, { message: 'Origem inválida.' }) origem?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @Matches(/^(?:\d{4})?$/, { message: 'CFOP deve ter 4 dígitos.' }) cfop?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @Matches(/^(?:\d{3})?$/, { message: 'CSOSN deve ter 3 dígitos.' }) csosn?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @Matches(/^(?:\d{2,3})?$/, { message: 'CST inválido.' }) cst?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(6) unidade?: string;
}
