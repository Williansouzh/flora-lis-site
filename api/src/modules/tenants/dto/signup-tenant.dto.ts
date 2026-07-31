import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsEmail,
  IsIn,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';
import { STORE_PERSONALITIES } from './update-tenant.dto';

export class SignupTenantDto {
  @ApiPropertyOptional({ example: 'FLORA-A1B2C3' })
  @IsOptional()
  @IsString()
  @Matches(/^[A-Za-z0-9-]{4,24}$/)
  referralCode?: string;

  @ApiProperty({ example: 'Floricultura Jardim Secreto' })
  @IsString()
  @MinLength(2)
  @MaxLength(80)
  storeName: string;

  @ApiProperty({
    example: 'jardim-secreto',
    description: 'Endereço da loja: {slug}.plataforma — minúsculas, números e hífens.',
  })
  @IsString()
  @Matches(/^[a-z0-9](?:[a-z0-9-]{1,38}[a-z0-9])?$/, {
    message: 'Endereço inválido: use 3–40 letras minúsculas, números e hífens.',
  })
  slug: string;

  @ApiProperty({ example: 'Maria Silva' })
  @IsString()
  @MinLength(2)
  @MaxLength(80)
  adminName: string;

  @ApiProperty({ example: 'maria@jardimsecreto.com.br' })
  @IsEmail()
  email: string;

  @ApiProperty({ minLength: 12 })
  @IsString()
  @MinLength(12, { message: 'A senha deve ter no mínimo 12 caracteres.' })
  @MaxLength(72)
  password: string;

  /** Personalidade escolhida na landing — pré-preenche o wizard de onboarding. */
  @ApiPropertyOptional({ enum: STORE_PERSONALITIES })
  @IsOptional()
  @IsIn(STORE_PERSONALITIES)
  personality?: (typeof STORE_PERSONALITIES)[number];
}
