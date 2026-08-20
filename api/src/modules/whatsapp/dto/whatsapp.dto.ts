import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsMongoId,
  IsOptional,
  IsString,
  Length,
  Max,
  Min,
  ValidateNested,
} from 'class-validator';
import { WHATSAPP_TEMPLATE_KEYS } from '../schemas/whatsapp-config.schema';
import { CONVERSATION_STATES } from '../schemas/conversation-ref.schema';

export class WhatsappTemplateDto {
  @ApiProperty({ enum: WHATSAPP_TEMPLATE_KEYS })
  @IsIn(WHATSAPP_TEMPLATE_KEYS as unknown as string[])
  key: string;

  @ApiProperty({ example: 'pedido_confirmado' })
  @IsString()
  @Length(1, 120)
  name: string;
}

export class UpdateWhatsappConfigDto {
  @ApiPropertyOptional({ description: 'WhatsApp Business Account da loja.' })
  @IsOptional()
  @IsString()
  @Length(0, 60)
  wabaId?: string;

  @ApiPropertyOptional({ description: 'Número da Meta que atende a loja.' })
  @IsOptional()
  @IsString()
  @Length(0, 60)
  phoneNumberId?: string;

  @ApiPropertyOptional({ description: 'Número como o cliente o vê.' })
  @IsOptional()
  @IsString()
  @Length(0, 30)
  displayNumber?: string;

  @ApiPropertyOptional({
    description: 'Token da Cloud API. Guardado cifrado e nunca devolvido.',
  })
  @IsOptional()
  @IsString()
  @Length(0, 500)
  accessToken?: string;

  @ApiPropertyOptional({ type: [WhatsappTemplateDto] })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => WhatsappTemplateDto)
  templates?: WhatsappTemplateDto[];

  @ApiPropertyOptional({ description: 'Liga o canal para esta loja.' })
  @IsOptional()
  @IsBoolean()
  active?: boolean;
}

export class StartConversationDto {
  @ApiProperty({ description: 'Identidade do contato no canal (waId).' })
  @IsString()
  @Length(5, 40)
  externalId: string;

  @ApiProperty({ description: 'Número da loja que recebeu a mensagem.' })
  @IsString()
  @Length(1, 60)
  phoneNumberId: string;

  @ApiPropertyOptional({ description: 'Id da conversa no serviço do canal.' })
  @IsOptional()
  @IsString()
  @Length(1, 120)
  externalConversationId?: string;

  @ApiPropertyOptional({ description: 'Cliente do core já identificado.' })
  @IsOptional()
  @IsMongoId()
  customerId?: string;
}

export class HandoffDto {
  @ApiProperty({ enum: ['human', 'bot'] })
  @IsIn(['human', 'bot'])
  to: 'human' | 'bot';

  @ApiPropertyOptional({ description: 'Por que a conversa mudou de mãos.' })
  @IsOptional()
  @IsString()
  @Length(0, 200)
  reason?: string;
}

export class ConsentDto {
  @ApiProperty({ description: 'O contato autorizou receber mensagens?' })
  @IsBoolean()
  granted: boolean;

  @ApiPropertyOptional({ description: 'Onde o consentimento foi dado.' })
  @IsOptional()
  @IsString()
  @Length(0, 120)
  source?: string;
}

export class LinkOrderDto {
  @ApiProperty({ description: 'Pedido criado a partir da conversa.' })
  @IsMongoId()
  orderId: string;
}

export class ConversationQueryDto {
  @ApiPropertyOptional({ enum: CONVERSATION_STATES })
  @IsOptional()
  @IsIn(CONVERSATION_STATES as unknown as string[])
  state?: (typeof CONVERSATION_STATES)[number];

  @ApiPropertyOptional({ default: 50, maximum: 200 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(200)
  limit?: number;
}
