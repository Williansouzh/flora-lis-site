import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsInt,
  IsISO8601,
  IsOptional,
  IsString,
  MaxLength,
  Min,
  NotEquals,
} from 'class-validator';

/** Reposição (entrada) de estoque — cria um lote (perecibilidade FEFO). */
export class RestockDto {
  @ApiProperty({ example: 10, description: 'Quantidade adicionada' })
  @IsInt()
  @Min(1)
  quantity: number;

  @ApiPropertyOptional({
    example: '2026-07-15',
    description: 'Validade do lote (ISO). Vazio = não perecível.',
  })
  @IsOptional()
  @IsISO8601()
  expiresAt?: string;

  @ApiPropertyOptional({ example: 1500, description: 'Custo unitário em centavos' })
  @IsOptional()
  @IsInt()
  @Min(0)
  cost?: number;

  @ApiPropertyOptional({ example: 'Compra do fornecedor X' })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  note?: string;
}

/** Ajuste manual (correção ±). */
export class AdjustDto {
  @ApiProperty({ example: -2, description: 'Variação (positiva ou negativa, ≠ 0)' })
  @IsInt()
  @NotEquals(0)
  delta: number;

  @ApiPropertyOptional({ example: 'Contagem de inventário' })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  note?: string;
}

/** Perda/descarte (flores murchas, quebra). */
export class LossDto {
  @ApiProperty({ example: 3, description: 'Quantidade descartada' })
  @IsInt()
  @Min(1)
  quantity: number;

  @ApiPropertyOptional({ example: 'Flores murchas' })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  note?: string;
}
