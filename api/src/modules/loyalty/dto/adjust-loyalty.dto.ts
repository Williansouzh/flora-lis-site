import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsEnum, IsInt, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';
import { LOYALTY_KINDS, type LoyaltyKind } from '../schemas/loyalty-entry.schema';

/**
 * Ajuste manual de saldo pelo painel. É uma entrada de razão como qualquer
 * outra — nunca uma edição do saldo — e exige motivo, porque mexer no passivo
 * da loja sem rastro é exatamente o que a auditoria precisa impedir.
 */
export class AdjustLoyaltyDto {
  @ApiProperty({ enum: LOYALTY_KINDS })
  @IsEnum(LOYALTY_KINDS)
  kind: LoyaltyKind;

  @ApiProperty({
    description:
      'Positivo credita, negativo debita. Pontos são inteiros; cashback em centavos.',
  })
  @IsInt()
  amount: number;

  @ApiProperty({ description: 'Motivo registrado no extrato e na auditoria.' })
  @IsString()
  @MinLength(5)
  @MaxLength(200)
  reason: string;

  @ApiPropertyOptional({
    description:
      'Chave de idempotência. Sem ela, o mesmo ajuste enviado duas vezes ' +
      'credita duas vezes.',
  })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  idempotencyKey?: string;
}
