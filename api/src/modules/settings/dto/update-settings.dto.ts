import { IsInt, Min } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class UpdateSettingsDto {
  @ApiProperty({ description: 'Preço do cartão com mensagem em centavos', example: 590 })
  @IsInt()
  @Min(0)
  giftCardPrice: number;
}
