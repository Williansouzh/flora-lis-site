import { IsInt, IsOptional, IsString, Min } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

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

  @ApiPropertyOptional({ description: 'Emails dos admins para alertas (separados por vírgula).', example: 'a@b.com,c@d.com' })
  @IsOptional()
  @IsString()
  alertEmails?: string;
}
