import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { SUPPORTED_LOCALES, type Locale } from 'src/common/i18n/locales';
import { Type } from 'class-transformer';
import {
  IsArray,
  IsBoolean,
  IsIn,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
  ValidateNested,
} from 'class-validator';
import {
  TENANT_PLANS,
  TENANT_STATUSES,
  type TenantPlan,
  type TenantStatus,
} from '../schemas/tenant.schema';

/**
 * Enums do perfil de onboarding. Duplicados aqui (e não importados de
 * `types/settings.ts`) porque a API é um pacote à parte do front — o schema
 * guarda String livre, então divergir não quebra nada, só relaxa a validação.
 */
export const STORE_PERSONALITIES = [
  'romantica',
  'sofisticada',
  'natural',
  'moderna',
  'vibrante',
] as const;
export const STORE_OCCASIONS = [
  'diaADia',
  'casamentos',
  'presentes',
  'corporativo',
] as const;
export const STORE_GOALS = [
  'venderEntregar',
  'vitrineWhatsapp',
  'agendaEventos',
] as const;

/** Respostas da fase de descoberta do onboarding. */
export class StoreProfileDto {
  @ApiPropertyOptional({ enum: STORE_PERSONALITIES })
  @IsOptional()
  @IsIn(STORE_PERSONALITIES)
  personality?: (typeof STORE_PERSONALITIES)[number];

  @ApiPropertyOptional({ enum: STORE_OCCASIONS, isArray: true })
  @IsOptional()
  @IsArray()
  @IsIn(STORE_OCCASIONS, { each: true })
  occasions?: (typeof STORE_OCCASIONS)[number][];

  @ApiPropertyOptional({ enum: STORE_GOALS })
  @IsOptional()
  @IsIn(STORE_GOALS)
  goal?: (typeof STORE_GOALS)[number];

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(120)
  region?: string;
}

/** Atualização de tenant pelo superadmin (gestão da plataforma). */
export class UpdateTenantDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(80)
  name?: string;

  @ApiPropertyOptional({ enum: TENANT_STATUSES })
  @IsOptional()
  @IsIn(TENANT_STATUSES)
  status?: TenantStatus;

  @ApiPropertyOptional({ enum: TENANT_PLANS })
  @IsOptional()
  @IsIn(TENANT_PLANS)
  plan?: TenantPlan;

  @ApiPropertyOptional({ description: 'Domínio próprio (vazio remove).' })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  customDomain?: string;
}

/**
 * Pedido de domínio próprio. A validação forte (formato, domínio da própria
 * plataforma, sufixos reservados) fica no `CustomDomainService`, junto com a
 * verificação de posse — aqui só o básico de tamanho.
 */
export class RequestDomainDto {
  @ApiProperty({ example: 'www.minhaflora.com.br' })
  @IsString()
  @MinLength(4)
  @MaxLength(120)
  domain: string;
}

/** Redefinição de senha de um admin de loja pelo superadmin. */
export class ResetUserPasswordDto {
  @ApiProperty({ minLength: 12 })
  @IsString()
  @MinLength(12, { message: 'A senha deve ter no mínimo 12 caracteres.' })
  @MaxLength(72)
  password: string;
}

/** Atualização do próprio tenant pelo admin da loja. */
export class UpdateMyTenantDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(80)
  name?: string;

  @ApiPropertyOptional({ description: 'Concluir o wizard de onboarding.' })
  @IsOptional()
  @IsBoolean()
  onboardingCompleted?: boolean;

  @ApiPropertyOptional({ type: StoreProfileDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => StoreProfileDto)
  profile?: StoreProfileDto;

  /**
   * Idiomas em que a VITRINE responde.
   *
   * Lista vazia é aceita e significa "só o idioma padrão": o controller
   * garante a presença dele de qualquer forma, porque é o idioma servido na
   * URL sem prefixo — ele existe mesmo que o lojista o tire da lista.
   */
  @ApiPropertyOptional({ enum: SUPPORTED_LOCALES, isArray: true })
  @IsOptional()
  @IsArray()
  @IsIn(SUPPORTED_LOCALES, { each: true })
  supportedLocales?: Locale[];
}
