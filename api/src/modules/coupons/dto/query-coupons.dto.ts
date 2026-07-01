import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsInt, IsOptional, Min } from 'class-validator';

/** Paginação da listagem admin de cupons. */
export class QueryCouponsDto {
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
}
