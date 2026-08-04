import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsInt, IsOptional, IsString, Min, MaxLength } from 'class-validator';
import {
  CUSTOM_ORDER_STATUSES,
  CustomOrderStatus,
} from '../schemas/custom-order-request.schema';

/** Ações da loja sobre uma solicitação: orçar, aprovar, rejeitar, anotar. */
export class UpdateCustomOrderRequestDto {
  @ApiPropertyOptional({ enum: CUSTOM_ORDER_STATUSES })
  @IsOptional()
  @IsIn(CUSTOM_ORDER_STATUSES)
  status?: CustomOrderStatus;

  @ApiPropertyOptional({ description: 'Valor orçado, em centavos.', minimum: 0 })
  @IsOptional()
  @IsInt()
  @Min(0)
  quotedPrice?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  adminNotes?: string;
}
