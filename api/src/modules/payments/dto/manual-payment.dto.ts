import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsDateString,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';
import {
  PAYMENT_EVIDENCE_TYPES,
  PaymentEvidenceType,
} from '../schemas/payment-transaction.schema';

/** Só caracteres de referência bancária: nada de espaço, controle ou markup. */
const SAFE_REFERENCE = /^[A-Za-z0-9._:-]+$/;

export class ManualPaymentEvidenceDto {
  @ApiProperty({ enum: PAYMENT_EVIDENCE_TYPES, example: 'bank_statement' })
  @IsEnum(PAYMENT_EVIDENCE_TYPES)
  type: PaymentEvidenceType;

  @ApiPropertyOptional({
    description: 'Referência curta para reencontrar o crédito no banco.',
    example: 'E12345678202608191200',
  })
  @IsOptional()
  @IsString()
  @MaxLength(80)
  @Matches(SAFE_REFERENCE, { message: 'Referência de evidência inválida.' })
  reference?: string;

  @ApiPropertyOptional({ description: 'Observação do operador.' })
  @IsOptional()
  @IsString()
  @MaxLength(300)
  note?: string;
}

export class ConfirmManualPaymentDto {
  @ApiProperty({ description: 'Valor recebido em centavos.', example: 15000 })
  @IsInt()
  @Min(1)
  amount: number;

  @ApiPropertyOptional({ description: 'Identificador do crédito no banco.' })
  @IsOptional()
  @IsString()
  @MaxLength(80)
  @Matches(SAFE_REFERENCE, { message: 'Identificador externo inválido.' })
  externalId?: string;

  @ApiProperty({ type: ManualPaymentEvidenceDto })
  @ValidateNested()
  @Type(() => ManualPaymentEvidenceDto)
  evidence: ManualPaymentEvidenceDto;

  @ApiPropertyOptional({ description: 'Quando o dinheiro entrou (ISO 8601).' })
  @IsOptional()
  @IsDateString()
  receivedAt?: string;

  @ApiProperty({
    description:
      'Chave do comando. Reenviar o mesmo formulário não confirma duas vezes.',
    example: 'a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c5d',
  })
  @IsString()
  @MinLength(8)
  @MaxLength(120)
  @Matches(SAFE_REFERENCE, { message: 'Chave de idempotência inválida.' })
  idempotencyKey: string;
}
