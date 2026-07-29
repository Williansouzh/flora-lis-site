import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsInt,
  IsOptional,
  IsString,
  Min,
  MaxLength,
  MinLength,
  ValidateNested,
} from 'class-validator';

export class ResolvedItemDto {
  @ApiProperty()
  @IsString()
  @MinLength(1)
  productId: string;

  @ApiProperty({ minimum: 1 })
  @IsInt()
  @Min(1)
  quantity: number;
}

export class PartialRefundDto {
  @ApiProperty({ description: 'Valor a reembolsar em centavos.', minimum: 1 })
  @IsInt()
  @Min(1)
  amount: number;

  @ApiProperty({ maxLength: 500 })
  @IsString()
  @MinLength(3)
  @MaxLength(500)
  reason: string;

  @ApiPropertyOptional({ type: [ResolvedItemDto] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(100)
  @ValidateNested({ each: true })
  @Type(() => ResolvedItemDto)
  items?: ResolvedItemDto[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  restock?: boolean;
}

export class SubstitutionDto {
  @ApiProperty()
  @IsString()
  @MinLength(1)
  originalProductId: string;

  @ApiProperty()
  @IsString()
  @MinLength(1)
  substituteProductId: string;

  @ApiProperty({ minimum: 1 })
  @IsInt()
  @Min(1)
  quantity: number;

  @ApiProperty({ maxLength: 500 })
  @IsString()
  @MinLength(3)
  @MaxLength(500)
  reason: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  restockOriginal?: boolean;
}
