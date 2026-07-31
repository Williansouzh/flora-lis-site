import { ApiProperty } from '@nestjs/swagger';
import { IsEmail, IsString, MaxLength, MinLength } from 'class-validator';

export class ForgotPasswordDto {
  @ApiProperty({ example: 'dona@floricultura.com.br' })
  @IsEmail({}, { message: 'Email inválido.' })
  email: string;
}

export class ResetPasswordDto {
  @ApiProperty({ description: 'Token recebido por email.' })
  @IsString()
  @MinLength(32)
  @MaxLength(128)
  token: string;

  @ApiProperty({ minLength: 12 })
  @IsString()
  @MinLength(12, { message: 'A senha deve ter no mínimo 12 caracteres.' })
  @MaxLength(72)
  password: string;
}
