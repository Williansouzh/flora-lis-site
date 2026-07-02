import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import {
  IsBoolean,
  IsInt,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

const CEP_PATTERN = /^\d{5}-?\d{3}$/;
const CEP_MSG = 'CEP inválido: use o formato 00000-000.';

export class CreateDeliveryZoneDto {
  @ApiProperty({ example: 'Centro' })
  @IsString()
  @MinLength(2)
  @MaxLength(60)
  name: string;

  @ApiProperty({ example: '01000-000', description: 'Início da faixa de CEP.' })
  @Matches(CEP_PATTERN, { message: CEP_MSG })
  zipStart: string;

  @ApiProperty({ example: '01499-999', description: 'Fim da faixa de CEP.' })
  @Matches(CEP_PATTERN, { message: CEP_MSG })
  zipEnd: string;

  @ApiProperty({ example: 1500, description: 'Taxa em centavos. 0 = grátis.' })
  @IsInt()
  @Min(0)
  fee: number;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class UpdateDeliveryZoneDto extends PartialType(CreateDeliveryZoneDto) {}
