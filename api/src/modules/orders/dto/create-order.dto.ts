import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsInt,
  IsOptional,
  IsString,
  Matches,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';

const PHONE_REGEX = /^\(?\d{2}\)?\s?\d{4,5}-?\d{4}$/;
const CEP_REGEX = /^\d{5}-?\d{3}$/;

export class OrderItemDto {
  @ApiProperty()
  @IsString()
  @MinLength(1)
  productId: string;

  @ApiProperty()
  @IsInt()
  @Min(1)
  quantity: number;
}

export class AddressDto {
  @ApiProperty()
  @IsString()
  @MinLength(2)
  recipientName: string;

  @ApiProperty()
  @IsString()
  @MinLength(2)
  street: string;

  @ApiProperty()
  @IsString()
  @MinLength(1)
  number: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  complement?: string;

  @ApiProperty()
  @IsString()
  @MinLength(2)
  neighborhood: string;

  @ApiProperty()
  @IsString()
  @MinLength(2)
  city: string;

  @ApiProperty({ example: 'SP' })
  @IsString()
  @MinLength(2)
  state: string;

  @ApiProperty({ example: '01310-100' })
  @Matches(CEP_REGEX, { message: 'CEP inválido. Use o formato 00000-000.' })
  zipCode: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  deliveryNotes?: string;
}

/**
 * Payload do checkout. NOTA: o cliente NÃO envia preços — o servidor recalcula
 * tudo a partir do catálogo. Só o produto e a quantidade são aceitos.
 */
export class CreateOrderDto {
  @ApiProperty()
  @IsString()
  @MinLength(2)
  customerName: string;

  @ApiProperty({ example: '(11) 99999-9999' })
  @Matches(PHONE_REGEX, { message: 'Telefone inválido. Use (11) 99999-9999.' })
  customerPhone: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  deliveryDate?: string;

  @ApiProperty({ type: AddressDto })
  @ValidateNested()
  @Type(() => AddressDto)
  address: AddressDto;

  @ApiProperty({ type: [OrderItemDto] })
  @ValidateNested({ each: true })
  @ArrayMinSize(1, { message: 'O carrinho está vazio.' })
  @Type(() => OrderItemDto)
  items: OrderItemDto[];
}
