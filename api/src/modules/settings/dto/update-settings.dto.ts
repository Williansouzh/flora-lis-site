import { IsEnum, IsInt, IsOptional, IsString, Max, Min } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { PAYMENT_GATEWAYS, type PaymentGateway } from '../schemas/settings.schema';

export class UpdateSettingsDto {
  @ApiProperty({ description: 'Preço do cartão com mensagem em centavos', example: 590 })
  @IsInt()
  @Min(0)
  giftCardPrice: number;

  @ApiPropertyOptional({ description: 'Taxa de entrega em centavos. 0 = grátis.', example: 1500 })
  @IsOptional()
  @IsInt()
  @Min(0)
  deliveryFee?: number;

  @ApiPropertyOptional({ description: 'Emails dos admins para alertas (separados por vírgula).' })
  @IsOptional()
  @IsString()
  alertEmails?: string;

  @ApiPropertyOptional({ enum: PAYMENT_GATEWAYS, description: 'Gateway de pagamento ativo.' })
  @IsOptional()
  @IsEnum(PAYMENT_GATEWAYS)
  paymentGateway?: PaymentGateway;

  @ApiPropertyOptional({ description: 'Access Token do Mercado Pago (admin-only).' })
  @IsOptional()
  @IsString()
  mercadoPagoAccessToken?: string;

  @ApiPropertyOptional({ description: 'Número WhatsApp da loja (ex: 5511999999999).' })
  @IsOptional()
  @IsString()
  whatsappNumber?: string;

  @ApiPropertyOptional({ description: 'Hora limite para entrega no mesmo dia (0–23).', example: 16 })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(23)
  deliveryTimeCutoffHour?: number;
}
