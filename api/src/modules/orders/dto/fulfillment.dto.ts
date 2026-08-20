import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsEnum,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';
import {
  FULFILLMENT_STATES,
  FulfillmentState,
} from '../../fulfillment/schemas/fulfillment.schema';

const SAFE_KEY = /^[A-Za-z0-9._:-]+$/;

export class TransitionFulfillmentDto {
  @ApiProperty({ enum: FULFILLMENT_STATES, example: 'out_for_delivery' })
  @IsEnum(FULFILLMENT_STATES)
  targetState: FulfillmentState;

  @ApiPropertyOptional({ enum: FULFILLMENT_STATES })
  @IsOptional()
  @IsEnum(FULFILLMENT_STATES)
  expectedState?: FulfillmentState;

  @ApiProperty({ description: 'Chave do comando; reenvio não repete efeito.' })
  @IsString()
  @MinLength(8)
  @MaxLength(120)
  @Matches(SAFE_KEY, { message: 'Chave de idempotência inválida.' })
  idempotencyKey: string;

  @ApiPropertyOptional({ description: 'Motivo (obrigatório na falha).' })
  @IsOptional()
  @IsString()
  @MaxLength(300)
  reason?: string;

  @ApiPropertyOptional({ description: 'Quem saiu com a entrega.' })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  courier?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(60)
  @Matches(SAFE_KEY, { message: 'Código de rastreio inválido.' })
  trackingCode?: string;
}

export class QueryFulfillmentsDto {
  @ApiPropertyOptional({ enum: FULFILLMENT_STATES })
  @IsOptional()
  @IsEnum(FULFILLMENT_STATES)
  state?: FulfillmentState;
}
