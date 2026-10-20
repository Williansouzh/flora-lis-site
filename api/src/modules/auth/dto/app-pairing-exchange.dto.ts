import { ApiProperty } from '@nestjs/swagger';
import { IsString, Length } from 'class-validator';

export class AppPairingExchangeDto {
  @ApiProperty({ description: 'Grant opaco do QR code de "App móvel", válido por 2 minutos.' })
  @IsString()
  @Length(64, 64)
  code: string;
}
