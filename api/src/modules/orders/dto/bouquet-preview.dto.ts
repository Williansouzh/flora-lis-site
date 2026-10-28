import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsBoolean,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';

/**
 * Caminho do próprio upload (`/uploads/...`) ou URL http(s) do bucket.
 * `//host` fica de fora: é URL de outra origem disfarçada de caminho.
 */
const PHOTO_URL_PATTERN = /^(https?:\/\/\S+|\/(?!\/)\S*)$/;

export class SendBouquetPreviewDto {
  @ApiProperty({ example: '/uploads/loja/buque-pronto.webp' })
  @IsString()
  @MaxLength(2048)
  @Matches(PHOTO_URL_PATTERN, { message: 'URL da foto inválida.' })
  photoUrl: string;

  @ApiPropertyOptional({ example: 'Trocamos a fita por uma de cetim marfim.' })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  note?: string;
}

export class BouquetPreviewDecisionDto {
  @ApiProperty({ description: 'Token da página de acompanhamento do pedido.' })
  @IsString()
  @MinLength(8)
  @MaxLength(200)
  token: string;

  @ApiProperty()
  @IsBoolean()
  approve: boolean;

  @ApiPropertyOptional({
    description: 'O que mudar (obrigatório para pedir ajuste) ou um recado.',
  })
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  comment?: string;
}
