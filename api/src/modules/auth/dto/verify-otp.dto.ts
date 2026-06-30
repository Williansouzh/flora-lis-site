import { ApiProperty } from '@nestjs/swagger';
import { IsString, Length } from 'class-validator';

export class VerifyOtpDto {
  @ApiProperty({ description: 'Token temporário recebido na resposta do login.' })
  @IsString()
  pendingToken: string;

  @ApiProperty({ description: 'Código de 6 dígitos enviado por email.' })
  @IsString()
  @Length(6, 6)
  code: string;
}
