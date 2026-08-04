import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsOptional } from 'class-validator';
import { PaginationQueryDto } from 'src/common/dto/pagination-query.dto';
import {
  CUSTOM_ORDER_STATUSES,
  CustomOrderStatus,
} from '../schemas/custom-order-request.schema';

/** Filtros da listagem admin de solicitações de pedido personalizado. */
export class QueryCustomOrderRequestDto extends PaginationQueryDto {
  @ApiPropertyOptional({ enum: CUSTOM_ORDER_STATUSES })
  @IsOptional()
  @IsIn(CUSTOM_ORDER_STATUSES)
  status?: CustomOrderStatus;
}
