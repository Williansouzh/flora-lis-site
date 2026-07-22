import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsBoolean,
  IsIn,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
} from 'class-validator';
import {
  TENANT_PLANS,
  TENANT_STATUSES,
  type TenantPlan,
  type TenantStatus,
} from '../schemas/tenant.schema';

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
  @ApiProperty({ minLength: 8 })
  @IsString()
  @MinLength(8, { message: 'A senha deve ter no mínimo 8 caracteres.' })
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
}
