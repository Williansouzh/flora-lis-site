import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsInt, IsOptional, IsString, Min, MaxLength } from 'class-validator';
import { CASH_MOVEMENT_TYPES, CashMovementType } from '../schemas/cash-session.schema';

export class OpenCashSessionDto {
  @ApiProperty({ description: 'Fundo de troco na abertura, em centavos.', minimum: 0 })
  @IsInt()
  @Min(0)
  openingFloat: number;
}

export class CashMovementDto {
  @ApiProperty({ enum: CASH_MOVEMENT_TYPES })
  @IsIn(CASH_MOVEMENT_TYPES)
  type: CashMovementType;

  @ApiProperty({ description: 'Valor em centavos.', minimum: 1 })
  @IsInt()
  @Min(1)
  amount: number;

  @ApiPropertyOptional({ maxLength: 200 })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  reason?: string;
}

export class CloseCashSessionDto {
  @ApiProperty({ description: 'Dinheiro contado na gaveta, em centavos.', minimum: 0 })
  @IsInt()
  @Min(0)
  countedCash: number;
}
