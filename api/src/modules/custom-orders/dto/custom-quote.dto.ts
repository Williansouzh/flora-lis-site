import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsInt,
  IsMongoId,
  IsOptional,
  IsString,
  MaxLength,
  Max,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';

export class QuoteLineDto {
  @ApiProperty({ example: 'Cesta grande com rosas e lírios' })
  @IsString()
  @MinLength(3)
  @MaxLength(200)
  description: string;

  @ApiProperty({ example: 1 })
  @IsInt()
  @Min(1)
  quantity: number;

  @ApiProperty({ description: 'Preço unitário em centavos.', example: 25000 })
  @IsInt()
  @Min(0)
  unitPrice: number;
}

export class DraftQuoteDto {
  @ApiProperty({ type: [QuoteLineDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(30)
  @ValidateNested({ each: true })
  @Type(() => QuoteLineDto)
  lines: QuoteLineDto[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  notes?: string;
}

export class PublishQuoteDto {
  @ApiPropertyOptional({ description: 'Dias de validade (padrão 7).' })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(90)
  validityDays?: number;
}

export class QuoteDecisionDto {
  @ApiProperty({ description: 'Token recebido no link.' })
  @IsString()
  @MinLength(16)
  @MaxLength(120)
  token: string;

  @ApiProperty()
  @IsBoolean()
  accept: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(300)
  reason?: string;
}

export class ConvertQuoteDto {
  @ApiProperty({ description: 'Pedido criado a partir do orçamento aceito.' })
  @IsMongoId()
  orderId: string;
}
