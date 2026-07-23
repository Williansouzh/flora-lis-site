import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsIn, IsInt, IsOptional, IsString, Min } from 'class-validator';
import { ORDER_STATUSES, type OrderStatus } from '../schemas/order.schema';

/** Filtros + paginação da listagem admin de pedidos. */
export class QueryOrdersDto {
  @ApiPropertyOptional({ description: 'Página (1-based). Ausente = lista tudo.' })
  @IsOptional()
  @IsInt()
  @Min(1)
  page?: number;

  @ApiPropertyOptional({ description: 'Itens por página.', default: 20 })
  @IsOptional()
  @IsInt()
  @Min(1)
  limit?: number;

  @ApiPropertyOptional({ enum: ORDER_STATUSES })
  @IsOptional()
  @IsIn(ORDER_STATUSES)
  status?: OrderStatus;

  @ApiPropertyOptional({ description: 'Busca por nome ou telefone do cliente.' })
  @IsOptional()
  @IsString()
  search?: string;

  @ApiPropertyOptional({ description: 'Valor mínimo do pedido em centavos.' })
  @IsOptional()
  @Transform(({ value }) => (value == null ? value : Number(value)))
  @IsInt()
  @Min(0)
  minTotal?: number;

  @ApiPropertyOptional({ description: 'Valor máximo do pedido em centavos.' })
  @IsOptional()
  @Transform(({ value }) => (value == null ? value : Number(value)))
  @IsInt()
  @Min(0)
  maxTotal?: number;
}
