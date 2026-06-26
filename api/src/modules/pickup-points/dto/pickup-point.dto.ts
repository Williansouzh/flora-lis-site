import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import {
  IsBoolean,
  IsOptional,
  IsString,
  Matches,
  MinLength,
} from 'class-validator';

const CEP_REGEX = /^\d{5}-?\d{3}$/;

export class CreatePickupPointDto {
  @ApiProperty({ example: 'Loja Centro' })
  @IsString()
  @MinLength(2)
  name: string;

  @ApiProperty()
  @IsString()
  @MinLength(2)
  street: string;

  @ApiProperty()
  @IsString()
  @MinLength(1)
  number: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  complement?: string;

  @ApiProperty()
  @IsString()
  @MinLength(2)
  neighborhood: string;

  @ApiProperty()
  @IsString()
  @MinLength(2)
  city: string;

  @ApiProperty({ example: 'SP' })
  @IsString()
  @MinLength(2)
  state: string;

  @ApiProperty({ example: '01310-100' })
  @Matches(CEP_REGEX, { message: 'CEP inválido. Use o formato 00000-000.' })
  zipCode: string;

  @ApiPropertyOptional({ example: 'Seg–Sex 9h–18h' })
  @IsOptional()
  @IsString()
  hours?: string;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class UpdatePickupPointDto extends PartialType(CreatePickupPointDto) {}
