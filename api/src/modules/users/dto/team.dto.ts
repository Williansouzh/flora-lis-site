import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { SUPPORTED_LOCALES, type Locale } from 'src/common/i18n/locales';
import {
  IsEmail,
  IsIn,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
} from 'class-validator';

/** Papéis atribuíveis pela loja — superadmin é exclusivo da plataforma. */
export const TEAM_ROLES = ['master', 'gerente', 'caixa'] as const;
export type TeamRole = (typeof TEAM_ROLES)[number];

export class CreateTeamUserDto {
  @ApiProperty({ example: 'João Silva' })
  @IsString()
  @MinLength(2)
  @MaxLength(80)
  name: string;

  @ApiProperty({ example: 'joao@floricultura.com.br' })
  @IsEmail({}, { message: 'Email inválido.' })
  email: string;

  @ApiProperty({ minLength: 12 })
  @IsString()
  @MinLength(12, { message: 'A senha deve ter no mínimo 12 caracteres.' })
  @MaxLength(72)
  password: string;

  @ApiProperty({ enum: TEAM_ROLES, default: 'gerente' })
  @IsIn(TEAM_ROLES)
  role: TeamRole;
}

export class UpdateTeamUserDto {
  @ApiPropertyOptional({ enum: TEAM_ROLES })
  @IsOptional()
  @IsIn(TEAM_ROLES)
  role?: TeamRole;

  @ApiPropertyOptional({ minLength: 12, description: 'Nova senha (opcional).' })
  @IsOptional()
  @IsString()
  @MinLength(12, { message: 'A senha deve ter no mínimo 12 caracteres.' })
  @MaxLength(72)
  password?: string;
}

export class ChangeMyPasswordDto {
  @ApiProperty()
  @IsString()
  @MinLength(1, { message: 'Informe a senha atual.' })
  currentPassword: string;

  @ApiProperty({ minLength: 12 })
  @IsString()
  @MinLength(12, { message: 'A nova senha deve ter no mínimo 12 caracteres.' })
  @MaxLength(72)
  newPassword: string;
}

export class ChangeMyLocaleDto {
  @ApiProperty({
    enum: SUPPORTED_LOCALES,
    nullable: true,
    description:
      '`null` devolve o operador ao padrão resolvido pela cadeia (cookie, ' +
      'Accept-Language, idioma da plataforma).',
  })
  @IsOptional()
  @IsIn([...SUPPORTED_LOCALES, null])
  locale: Locale | null;
}
