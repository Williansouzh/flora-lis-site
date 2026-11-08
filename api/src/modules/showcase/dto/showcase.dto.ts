import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import {
  IsBoolean,
  IsInt,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
} from 'class-validator';

export class CreateShowcaseItemDto {
  @ApiProperty({ example: 'Floricultura Jardim Secreto' })
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  storeName: string;

  @ApiProperty({ description: 'URL da imagem (upload).' })
  @IsString()
  @MinLength(1)
  @MaxLength(500)
  imageUrl: string;

  @ApiPropertyOptional({
    description: 'URL do print da versão mobile (upload). Vazio = sem celular.',
  })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  mobileImageUrl?: string;

  @ApiPropertyOptional({ description: 'Link para a loja.' })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  url?: string;

  @ApiPropertyOptional({ description: 'Ordem no carrossel.' })
  @IsOptional()
  @IsInt()
  order?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  active?: boolean;
}

export class UpdateShowcaseItemDto extends PartialType(CreateShowcaseItemDto) {}
