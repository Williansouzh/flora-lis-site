import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsEmail,
  IsOptional,
  IsString,
  Matches,
  MinLength,
  ValidateIf,
} from 'class-validator';

const PHONE_REGEX = /^\(?\d{2}\)?\s?\d{4,5}-?\d{4}$/;

/** Inscrição pública em um evento/workshop. */
export class RegisterDto {
  @ApiProperty()
  @IsString()
  @MinLength(2)
  name: string;

  @ApiProperty({ example: '(11) 99999-9999' })
  @Matches(PHONE_REGEX, { message: 'Telefone inválido. Use (11) 99999-9999.' })
  phone: string;

  @ApiPropertyOptional()
  @IsOptional()
  @ValidateIf((_, v) => v !== '' && v != null)
  @IsEmail({}, { message: 'E-mail inválido.' })
  email?: string;
}
