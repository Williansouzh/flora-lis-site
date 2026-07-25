import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsHexColor,
  IsISO8601,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';

/** Criação de campanha sazonal. Datas em ISO 8601; cores em #rrggbb. */
export class CreateCampaignDto {
  @ApiProperty({ example: 'Dia das Mães 2026' })
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  name: string;

  @ApiPropertyOptional({ description: 'Slug da landing (derivado do nome se vazio).' })
  @IsOptional()
  @Matches(/^[a-z0-9-]*$/, { message: 'Slug inválido.' })
  @MaxLength(60)
  slug?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  published?: boolean;

  @ApiProperty({ example: '2026-05-01T00:00:00.000Z' })
  @IsISO8601()
  startsAt: string;

  @ApiProperty({ example: '2026-05-11T23:59:59.000Z' })
  @IsISO8601()
  endsAt: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(120)
  heroTitle?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(200)
  heroSubtitle?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(500)
  heroImage?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(60)
  ctaLabel?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(200)
  ctaHref?: string;

  @ApiPropertyOptional({ example: '#c67b6a' })
  @IsOptional()
  @IsHexColor()
  accentColor?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(160)
  announcementText?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  showCountdown?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(120)
  collectionTitle?: string;

  @ApiPropertyOptional({ type: [String], description: 'IDs de produtos curados.' })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(48)
  @IsString({ each: true })
  productIds?: string[];
}
