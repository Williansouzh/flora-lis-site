import {
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  IsUrl,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { REVIEW_OCCASIONS, type ReviewOccasion } from '../schemas/review.schema';

/**
 * Envio de avaliação. `orderId` + `accessToken` são a prova de compra: o mesmo
 * par que o cliente já usa para acompanhar o pedido sem ter conta. O nome vem
 * do pedido, não do formulário — nome livre num campo que aparece na vitrine é
 * convite para se passar por outra pessoa.
 */
export class CreateReviewDto {
  @ApiProperty()
  @IsString()
  @MinLength(2)
  productId: string;

  @ApiProperty({ description: 'Pedido entregue que contém o produto.' })
  @IsString()
  @MinLength(2)
  orderId: string;

  @ApiProperty({ description: 'Token público do pedido (link do e-mail).' })
  @IsString()
  @MinLength(8)
  accessToken: string;

  @ApiProperty({ minimum: 1, maximum: 5 })
  @IsInt()
  @Min(1)
  @Max(5)
  rating: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  text?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUrl()
  photoUrl?: string;

  @ApiPropertyOptional({ enum: REVIEW_OCCASIONS })
  @IsOptional()
  @IsEnum(REVIEW_OCCASIONS)
  occasion?: ReviewOccasion;
}

/** Resposta pública da loja a uma avaliação. */
export class ReplyReviewDto {
  @ApiProperty()
  @IsString()
  @MinLength(2)
  @MaxLength(1000)
  reply: string;
}
