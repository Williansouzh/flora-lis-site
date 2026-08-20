import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsBoolean,
  IsEnum,
  IsInt,
  IsMongoId,
  IsNumber,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import {
  SUBSTITUTION_MODES,
  SubstitutionMode,
} from '../schemas/substitution-policy.schema';

export class ProposeSubstitutionDto {
  @ApiProperty()
  @IsMongoId()
  orderId: string;

  @ApiProperty({ example: 0 })
  @IsInt()
  @Min(0)
  orderItemIndex: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsMongoId()
  jobId?: string;

  @ApiProperty()
  @IsMongoId()
  originalInventoryItemId: string;

  @ApiProperty()
  @IsMongoId()
  substituteInventoryItemId: string;

  @ApiProperty({ example: 12 })
  @IsNumber()
  @Min(0.001)
  @Max(100000)
  quantity: number;

  @ApiProperty({
    description: 'Diferença de custo em centavos (negativo = mais barato).',
    example: 500,
  })
  @IsInt()
  @Min(-1000000)
  @Max(1000000)
  costDelta: number;

  @ApiProperty({ description: 'Motivo da troca.', example: 'Rosa vermelha em falta' })
  @IsString()
  @MinLength(3)
  @MaxLength(300)
  reason: string;

  @ApiProperty({ description: 'Chave do comando; reenvio não duplica.' })
  @IsString()
  @MinLength(8)
  @MaxLength(120)
  @Matches(/^[A-Za-z0-9._:-]+$/, { message: 'Chave de idempotência inválida.' })
  idempotencyKey: string;
}

export class DecideSubstitutionDto {
  @ApiProperty({ description: 'true aprova, false recusa.' })
  @IsBoolean()
  approve: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(300)
  reason?: string;
}

export class ConsentDecisionDto {
  @ApiProperty({ description: 'Token recebido no link.' })
  @IsString()
  @MinLength(16)
  @MaxLength(120)
  token: string;

  @ApiProperty()
  @IsBoolean()
  approve: boolean;
}

export class PublishSubstitutionPolicyDto {
  @ApiPropertyOptional({ enum: SUBSTITUTION_MODES })
  @IsOptional()
  @IsEnum(SUBSTITUTION_MODES)
  defaultMode?: SubstitutionMode;

  @ApiPropertyOptional({ description: 'Teto de encarecimento pré-aprovado (%).' })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(100)
  preapprovedCostTolerancePercent?: number;

  @ApiPropertyOptional({ description: 'Horas para o comprador responder.' })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(168)
  consentWindowHours?: number;
}
