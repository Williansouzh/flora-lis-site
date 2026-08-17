import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsEnum, IsOptional, IsString, MaxLength } from 'class-validator';
import { ORDER_STATUSES, OrderStatus } from '../schemas/order.schema';

export class UpdateOrderStatusDto {
  @ApiProperty({ enum: ORDER_STATUSES })
  @IsEnum(ORDER_STATUSES)
  status: OrderStatus;

  @ApiPropertyOptional({
    enum: ORDER_STATUSES,
    description:
      'Estado esperado para compare-and-swap. Obrigatório com idempotencyKey.',
  })
  @IsOptional()
  @IsEnum(ORDER_STATUSES)
  expectedState?: OrderStatus;

  @ApiPropertyOptional({
    maxLength: 120,
    description:
      'Chave estável do comando. Obrigatória com expectedState.',
  })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  idempotencyKey?: string;

  @ApiPropertyOptional({ maxLength: 300 })
  @IsOptional()
  @IsString()
  @MaxLength(300)
  reason?: string;

  @ApiPropertyOptional({ maxLength: 120 })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  correlationId?: string;
}
