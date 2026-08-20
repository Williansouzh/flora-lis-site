import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Length,
  Max,
  Min,
} from 'class-validator';
import { NOTIFICATION_DELIVERY_STATES } from '../schemas/notification.schema';
import { WEBHOOK_DELIVERY_STATES } from '../schemas/webhook-delivery.schema';

export class PublishTemplateDto {
  @ApiProperty({ example: 'Pedido recebido — {{storeName}}' })
  @IsString()
  @Length(3, 150)
  subject: string;

  @ApiProperty({
    example: 'Olá, {{customerName}}. Recebemos seu pedido.',
    description:
      'Aceita apenas as variáveis da chave; qualquer outra é recusada.',
  })
  @IsString()
  @Length(3, 500)
  body: string;
}

export class DeliveryLogQueryDto {
  @ApiPropertyOptional({ enum: NOTIFICATION_DELIVERY_STATES })
  @IsOptional()
  @IsIn(NOTIFICATION_DELIVERY_STATES as unknown as string[])
  state?: (typeof NOTIFICATION_DELIVERY_STATES)[number];

  @ApiPropertyOptional({ description: 'Pedido de origem.' })
  @IsOptional()
  @IsString()
  orderId?: string;

  @ApiPropertyOptional({ default: 50, maximum: 200 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(200)
  limit?: number;
}

export class WebhookLogQueryDto {
  @ApiPropertyOptional({ enum: WEBHOOK_DELIVERY_STATES })
  @IsOptional()
  @IsIn(WEBHOOK_DELIVERY_STATES as unknown as string[])
  state?: (typeof WEBHOOK_DELIVERY_STATES)[number];

  @ApiPropertyOptional({ description: 'Tipo do evento entregue.' })
  @IsOptional()
  @IsString()
  eventType?: string;

  @ApiPropertyOptional({ default: 50, maximum: 200 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(200)
  limit?: number;
}
