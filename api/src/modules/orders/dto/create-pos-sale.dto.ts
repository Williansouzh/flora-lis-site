import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsInt,
  IsIn,
  IsOptional,
  IsString,
  Min,
  MaxLength,
  Matches,
  ValidateNested,
} from 'class-validator';
import { POS_PAYMENT_METHODS, PosPaymentMethod } from '../schemas/order.schema';
import { OrderExtraFieldDto } from './create-order.dto';

export class PosItemDto {
  @ApiProperty()
  @IsString()
  productId: string;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsString()
  variantLabel?: string | null;

  @ApiProperty({ minimum: 1 })
  @IsInt()
  @Min(1)
  quantity: number;
}

export class PosPaymentDto {
  @ApiProperty({ enum: POS_PAYMENT_METHODS })
  @IsIn(POS_PAYMENT_METHODS)
  method: PosPaymentMethod;

  @ApiProperty({ description: 'Valor em centavos alocado a esta forma.', minimum: 0 })
  @IsInt()
  @Min(0)
  amount: number;
}

export class CreatePosSaleDto {
  @ApiProperty({ type: [PosItemDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(200)
  @ValidateNested({ each: true })
  @Type(() => PosItemDto)
  items: PosItemDto[];

  @ApiProperty({ type: [PosPaymentDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(5)
  @ValidateNested({ each: true })
  @Type(() => PosPaymentDto)
  payments: PosPaymentDto[];

  @ApiPropertyOptional({ description: 'Desconto no total, em centavos.', minimum: 0 })
  @IsOptional()
  @IsInt()
  @Min(0)
  discount?: number;

  @ApiPropertyOptional({ description: 'Nome do cliente (avulso por padrão).' })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  customerName?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(40)
  customerPhone?: string;

  @ApiPropertyOptional({ description: 'Solicita emissão fiscal para esta venda.' })
  @IsOptional()
  @IsBoolean()
  fiscal?: boolean;

  @ApiPropertyOptional({ description: 'CNPJ do comprador; quando informado, emite NF-e.' })
  @IsOptional()
  @IsString()
  @Matches(/^\d{14}$/)
  buyerCnpj?: string;

  @ApiPropertyOptional({
    type: [OrderExtraFieldDto],
    description: 'Campos extras da loja preenchidos no balcão.',
  })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(24)
  @ValidateNested({ each: true })
  @Type(() => OrderExtraFieldDto)
  extraFields?: OrderExtraFieldDto[];
}
