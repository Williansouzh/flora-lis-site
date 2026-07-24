import {
  IsEmail,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';

/** Confirmação de identidade para a exclusão self-service do cliente. */
export class EraseMyAccountDto {
  @IsString()
  @IsNotEmpty({ message: 'Informe sua senha para confirmar a exclusão.' })
  password: string;
}

/**
 * Identificação de um titular SEM conta (checkout convidado). O lojista
 * informa exatamente o contato que o titular usou nos pedidos/inscrições.
 */
export class SubjectContactDto {
  @IsOptional()
  @IsEmail({}, { message: 'E-mail inválido.' })
  email?: string;

  @IsOptional()
  @IsString()
  @MaxLength(30)
  phone?: string;
}
