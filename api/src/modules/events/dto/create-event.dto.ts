import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsBoolean,
  IsInt,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

/** Payload de criação de evento. `price` em CENTAVOS (0 = gratuito). */
export class CreateEventDto {
  @ApiProperty()
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  title: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Matches(/^[a-z0-9-]*$/, { message: 'Slug inválido.' })
  slug?: string;

  @ApiProperty()
  @IsString()
  @MinLength(10)
  @MaxLength(200)
  shortDescription: string;

  @ApiProperty()
  @IsString()
  @MinLength(10)
  description: string;

  @ApiProperty({ example: '2026-05-10T15:00' })
  @IsString()
  @MinLength(1)
  date: string;

  @ApiProperty()
  @IsString()
  @MinLength(2)
  location: string;

  @ApiProperty()
  @IsString()
  @MinLength(1)
  image: string;

  @ApiProperty({ description: 'Preço em centavos', example: 12000 })
  @IsInt()
  @Min(0)
  price: number;

  @ApiProperty({ example: 12 })
  @IsInt()
  @Min(1)
  capacity: number;

  @ApiProperty({ default: true })
  @IsBoolean()
  isActive: boolean;
}
