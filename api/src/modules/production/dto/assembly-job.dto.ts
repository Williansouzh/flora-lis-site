import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsEnum,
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
  WASTE_REASONS,
  WasteReason,
} from '../schemas/waste-record.schema';
import {
  ASSEMBLY_STATES,
  AssemblyState,
} from '../schemas/assembly-job.schema';

/** Estados que um operador pode comandar direto (separar tem rota própria). */
const OPERATOR_STATES = [
  'assembling',
  'ready',
  'blocked',
  'cancelled',
] as const;

export class QueryAssemblyJobsDto {
  @ApiPropertyOptional({ enum: ASSEMBLY_STATES })
  @IsOptional()
  @IsEnum(ASSEMBLY_STATES)
  state?: AssemblyState;

  @ApiPropertyOptional({ example: '2030-05-12' })
  @IsOptional()
  @IsString()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'Use o formato AAAA-MM-DD.' })
  dueDate?: string;
}

export class TransitionAssemblyJobDto {
  @ApiProperty({ enum: OPERATOR_STATES, example: 'assembling' })
  @IsEnum(OPERATOR_STATES)
  targetState: (typeof OPERATOR_STATES)[number];

  @ApiPropertyOptional({ description: 'Motivo (obrigatório no bloqueio).' })
  @IsOptional()
  @IsString()
  @MaxLength(300)
  reason?: string;
}

export class RecordWasteDto {
  @ApiProperty({ description: 'Insumo perdido.' })
  @IsMongoId()
  inventoryItemId: string;

  @ApiProperty({ example: 3 })
  @IsNumber()
  @Min(0.001)
  @Max(100000)
  quantity: number;

  @ApiProperty({ enum: WASTE_REASONS, example: 'quebra' })
  @IsEnum(WASTE_REASONS)
  reason: WasteReason;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(300)
  note?: string;

  @ApiProperty({ description: 'Chave do comando; reenvio não baixa de novo.' })
  @IsString()
  @MinLength(8)
  @MaxLength(120)
  @Matches(/^[A-Za-z0-9._:-]+$/, { message: 'Chave de idempotência inválida.' })
  idempotencyKey: string;
}
