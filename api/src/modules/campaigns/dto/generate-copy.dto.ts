import { ApiProperty } from '@nestjs/swagger';
import { IsString, MaxLength, MinLength } from 'class-validator';

/** Pedido de geração de textos de campanha por IA. */
export class GenerateCampaignCopyDto {
  @ApiProperty({ example: 'Dia das Mães 2026' })
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  name: string;
}
