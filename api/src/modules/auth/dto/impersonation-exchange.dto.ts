import { ApiProperty } from '@nestjs/swagger';
import { IsString, Length } from 'class-validator';

export class ImpersonationExchangeDto {
  @ApiProperty({ description: 'Grant opaco de suporte, válido por 60 segundos.' })
  @IsString()
  @Length(64, 64)
  code: string;
}
