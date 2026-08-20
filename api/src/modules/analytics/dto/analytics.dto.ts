import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsInt, IsOptional, Max, Min } from 'class-validator';

export class RebuildAnalyticsDto {
  @ApiPropertyOptional({
    default: 7,
    maximum: 90,
    description: 'Quantos dias reconstruir, contando de hoje para trás.',
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(90)
  days?: number;
}
