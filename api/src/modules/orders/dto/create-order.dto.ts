import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsEmail,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUppercase,
  IsUUID,
  Matches,
  MaxLength,
  Min,
  MinLength,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import { DELIVERY_METHODS, DELIVERY_TIME_WINDOWS, type DeliveryMethod, type DeliveryTimeWindow } from '../schemas/order.schema';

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

  @ApiPropertyOptional({ example: 'M', description: 'Variação escolhida (quando o produto tem variações).' })
  @IsOptional()
  @IsString()
  @MaxLength(40)
  variantLabel?: string;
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

export class GiftCardDto {
  @ApiProperty({ example: 'Feliz aniversário! Com amor.' })
  @IsString()
  @MinLength(1)
  @MaxLength(300)
  message: string;

  @ApiPropertyOptional({ example: 'João' })
  @IsOptional()
  @IsString()
  @MaxLength(60)
  from?: string;

  @ApiPropertyOptional({ example: 'Maria' })
  @IsOptional()
  @IsString()
  @MaxLength(60)
  to?: string;
}

/**
 * Payload do checkout. NOTA: o cliente NÃO envia preços — o servidor recalcula
 * tudo a partir do catálogo. Só o produto e a quantidade são aceitos.
 */
export class CreateOrderDto {
  @ApiPropertyOptional({
    description: 'Chave estável por tentativa para impedir pedido duplicado.',
  })
  @IsOptional()
  @IsUUID()
  idempotencyKey?: string;

  @ApiProperty()
  @IsString()
  @MinLength(2)
  customerName: string;

  @ApiProperty({ example: '(11) 99999-9999' })
  @Matches(PHONE_REGEX, { message: 'Telefone inválido. Use (11) 99999-9999.' })
  customerPhone: string;

  @ApiPropertyOptional({ example: 'cliente@email.com' })
  @IsOptional()
  @IsEmail({}, { message: 'Email inválido.' })
  customerEmail?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  deliveryDate?: string;

  @ApiPropertyOptional({ enum: DELIVERY_TIME_WINDOWS })
  @IsOptional()
  @IsIn([...DELIVERY_TIME_WINDOWS])
  deliveryTimeWindow?: DeliveryTimeWindow;

  @ApiPropertyOptional({ enum: DELIVERY_METHODS, default: 'entrega' })
  @IsOptional()
  @IsIn(DELIVERY_METHODS)
  deliveryMethod?: DeliveryMethod;

  // Endereço só é exigido (e validado) na entrega.
  @ApiPropertyOptional({ type: AddressDto })
  @ValidateIf((o: CreateOrderDto) => o.deliveryMethod !== 'retirada')
  @ValidateNested()
  @Type(() => AddressDto)
  address?: AddressDto;

  // Ponto de retirada só é exigido na retirada.
  @ApiPropertyOptional()
  @ValidateIf((o: CreateOrderDto) => o.deliveryMethod === 'retirada')
  @IsString()
  @MinLength(1, { message: 'Selecione o ponto de retirada.' })
  pickupPointId?: string;

  @ApiPropertyOptional({ type: GiftCardDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => GiftCardDto)
  giftCard?: GiftCardDto;

  @ApiPropertyOptional({ example: 'FLORES10' })
  @IsOptional()
  @IsString()
  @IsUppercase()
  couponCode?: string;

  @ApiProperty({ type: [OrderItemDto] })
  @ValidateNested({ each: true })
  @ArrayMinSize(1, { message: 'O carrinho está vazio.' })
  @Type(() => OrderItemDto)
  items: OrderItemDto[];
}
