import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsEmail,
  IsIn,
  IsInt,
  IsMongoId,
  IsOptional,
  IsString,
  IsUppercase,
  IsUUID,
  Matches,
  MaxLength,
  Max,
  Min,
  MinLength,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import {
  DELIVERY_METHODS,
  DELIVERY_TIME_WINDOWS,
  SUBSTITUTION_CHOICES,
  type DeliveryMethod,
  type DeliveryTimeWindow,
  type SubstitutionChoice,
} from '../schemas/order.schema';

const PHONE_REGEX = /^\(?\d{2}\)?\s?\d{4,5}-?\d{4}$/;
const CEP_REGEX = /^\d{5}-?\d{3}$/;

export class OrderItemDto {
  @ApiProperty()
  @IsString()
  @MinLength(1)
  @MaxLength(24)
  productId: string;

  @ApiProperty()
  @IsInt()
  @Min(1)
  @Max(100)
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
  @MaxLength(120)
  recipientName: string;

  @ApiProperty()
  @IsString()
  @MinLength(2)
  @MaxLength(160)
  street: string;

  @ApiProperty()
  @IsString()
  @MinLength(1)
  @MaxLength(20)
  number: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(120)
  complement?: string;

  @ApiProperty()
  @IsString()
  @MinLength(2)
  @MaxLength(100)
  neighborhood: string;

  @ApiProperty()
  @IsString()
  @MinLength(2)
  @MaxLength(100)
  city: string;

  @ApiProperty({ example: 'SP' })
  @IsString()
  @MinLength(2)
  @MaxLength(2)
  state: string;

  @ApiProperty({ example: '01310-100' })
  @Matches(CEP_REGEX, { message: 'CEP inválido. Use o formato 00000-000.' })
  zipCode: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(500)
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

  @ApiPropertyOptional({
    example: 'redoute-rosas-brancas',
    description:
      'Modelo de cartão da loja. A API copia o modelo para o pedido; um id inexistente ou desligado é recusado.',
  })
  @IsOptional()
  @IsString()
  @Matches(/^[a-z0-9-]{1,40}$/)
  templateId?: string;
}

/**
 * Resposta a um campo extra da loja. `label` chega pronto do BFF, que o copia
 * da definição do campo — o navegador não escolhe rótulo, só preenche valor.
 */
export class OrderExtraFieldDto {
  @ApiProperty({ example: 'deceased_name' })
  @IsString()
  @MaxLength(60)
  key: string;

  @ApiProperty({ example: 'Dados do falecido · Nome do falecido' })
  @IsString()
  @MaxLength(120)
  label: string;

  @ApiProperty({ example: 'José da Silva' })
  @IsString()
  @MaxLength(500)
  value: string;
}

/**
 * Payload do checkout. NOTA: o cliente NÃO envia preços — o servidor recalcula
 * tudo a partir do catálogo. Só o produto e a quantidade são aceitos.
 */
export class CreateOrderDto {
  @ApiPropertyOptional({
    description:
      'Cotação de entrega aceita (POST /delivery-promises/quote). Quando ' +
      'informada, a taxa cobrada é a que foi cotada.',
  })
  @IsOptional()
  @IsMongoId()
  deliveryPromiseId?: string;

  @ApiPropertyOptional({
    enum: SUBSTITUTION_CHOICES,
    description:
      'O que fazer se faltar material: manter exato, aceitar equivalente ou ' +
      'perguntar antes. Padrão: perguntar.',
  })
  @IsOptional()
  @IsIn(SUBSTITUTION_CHOICES)
  substitutionMode?: SubstitutionChoice;

  @ApiPropertyOptional({
    description:
      'Cotações de disponibilidade (POST /availability/quote), na mesma ordem ' +
      'dos itens. Obrigatórias quando a loja usa checkout estrito.',
    type: [String],
  })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(30)
  @IsMongoId({ each: true })
  availabilityQuoteIds?: string[];

  @ApiPropertyOptional({
    description: 'Chave estável por tentativa para impedir pedido duplicado.',
  })
  @IsOptional()
  @IsUUID()
  idempotencyKey?: string;

  @ApiProperty()
  @IsString()
  @MinLength(2)
  @MaxLength(120)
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
  @MaxLength(10)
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
  @MaxLength(24)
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
  @MaxLength(40)
  couponCode?: string;

  /**
   * Quanto do saldo de cashback usar, em centavos. O valor é apenas um PEDIDO:
   * a API valida contra o saldo real, o mínimo de resgate e o teto por pedido,
   * e devolve no pedido o que foi de fato aplicado.
   *
   * Só tem efeito para cliente autenticado — resgatar saldo informando o
   * e-mail de outra pessoa seria gastar o dinheiro dela.
   */
  @ApiPropertyOptional({ description: 'Cashback a usar, em centavos.' })
  @IsOptional()
  @IsInt()
  @Min(0)
  useCashback?: number;

  @ApiPropertyOptional({
    type: [OrderExtraFieldDto],
    description:
      'Respostas dos campos extras da loja, com rótulo já congelado pelo BFF.',
  })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(24)
  @ValidateNested({ each: true })
  @Type(() => OrderExtraFieldDto)
  extraFields?: OrderExtraFieldDto[];

  @ApiProperty({ type: [OrderItemDto] })
  @ValidateNested({ each: true })
  @ArrayMinSize(1, { message: 'O carrinho está vazio.' })
  @ArrayMaxSize(50, { message: 'O carrinho excede o limite de 50 itens.' })
  @Type(() => OrderItemDto)
  items: OrderItemDto[];
}
