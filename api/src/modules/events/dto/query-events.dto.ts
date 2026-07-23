import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsBooleanString, IsOptional } from 'class-validator';
import { PaginationQueryDto } from 'src/common/dto/pagination-query.dto';

export class QueryEventsDto extends PaginationQueryDto {
  @ApiPropertyOptional({
    description: 'Quando "true", retorna somente eventos ativos.',
  })
  @IsOptional()
  @IsBooleanString()
  onlyActive?: string;
}
