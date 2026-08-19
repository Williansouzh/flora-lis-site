import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import {
  IsBoolean,
  IsEnum,
  IsInt,
  IsMongoId,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateIf,
} from 'class-validator';
import { DELIVERY_WINDOWS, DeliveryWindow } from '../delivery-windows';
import {
  CAPACITY_RULE_KINDS,
  CapacityRuleKind,
} from '../schemas/delivery-capacity-rule.schema';

const CALENDAR_DATE = /^\d{4}-\d{2}-\d{2}$/;

export class CreateDeliveryCapacityRuleDto {
  @ApiProperty({ enum: CAPACITY_RULE_KINDS, example: 'recurring' })
  @IsEnum(CAPACITY_RULE_KINDS)
  kind: CapacityRuleKind;

  @ApiPropertyOptional({ description: '0 = domingo. Só em regra recorrente.' })
  @ValidateIf((dto: CreateDeliveryCapacityRuleDto) => dto.kind === 'recurring')
  @IsInt()
  @Min(0)
  @Max(6)
  weekday?: number;

  @ApiPropertyOptional({ example: '2026-05-10' })
  @ValidateIf((dto: CreateDeliveryCapacityRuleDto) => dto.kind !== 'recurring')
  @IsString()
  @Matches(CALENDAR_DATE, { message: 'Use o formato AAAA-MM-DD.' })
  date?: string;

  @ApiPropertyOptional({ enum: DELIVERY_WINDOWS, description: 'Vazio = todas.' })
  @IsOptional()
  @IsEnum(DELIVERY_WINDOWS)
  window?: DeliveryWindow;

  @ApiPropertyOptional({ description: 'Vazio = todas as zonas.' })
  @IsOptional()
  @IsMongoId()
  zoneId?: string;

  @ApiProperty({ description: 'Entregas aceitas na janela.', example: 20 })
  @IsInt()
  @Min(0)
  @Max(10000)
  capacity: number;

  @ApiPropertyOptional({
    description: 'Minutos antes do início da janela para fechar os pedidos.',
    example: 120,
  })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(20160)
  cutoffMinutes?: number;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(200)
  note?: string;
}

export class UpdateDeliveryCapacityRuleDto extends PartialType(
  CreateDeliveryCapacityRuleDto,
) {}

export class QuoteDeliveryPromiseDto {
  @ApiProperty({ enum: ['entrega', 'retirada'], example: 'entrega' })
  @IsEnum(['entrega', 'retirada'])
  method: 'entrega' | 'retirada';

  @ApiPropertyOptional({ example: '01310-100' })
  @ValidateIf((dto: QuoteDeliveryPromiseDto) => dto.method === 'entrega')
  @IsString()
  @MaxLength(9)
  zipCode?: string;

  @ApiProperty({ example: '2030-05-12' })
  @IsString()
  @Matches(CALENDAR_DATE, { message: 'Use o formato AAAA-MM-DD.' })
  date: string;

  @ApiPropertyOptional({ enum: DELIVERY_WINDOWS })
  @IsOptional()
  @IsEnum(DELIVERY_WINDOWS)
  window?: DeliveryWindow;
}

export class QueryDeliverySlotsDto {
  @ApiProperty({ example: '2026-05-10' })
  @IsString()
  @Matches(CALENDAR_DATE, { message: 'Use o formato AAAA-MM-DD.' })
  date: string;

  @ApiPropertyOptional({ example: '01310-100' })
  @IsOptional()
  @IsString()
  @MaxLength(9)
  zipCode?: string;
}
