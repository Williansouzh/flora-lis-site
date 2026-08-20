import { ApiProperty } from '@nestjs/swagger';
import { IsInt, IsString, Matches, Max, MaxLength, Min } from 'class-validator';

export class QuoteAvailabilityDto {
  @ApiProperty({ example: 'var_a1b2c3d4e5f60718293a4b5c' })
  @IsString()
  @MaxLength(40)
  variantId: string;

  @ApiProperty({ example: 2 })
  @IsInt()
  @Min(1)
  @Max(999)
  quantity: number;

  @ApiProperty({ example: '2030-05-12' })
  @IsString()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'Use o formato AAAA-MM-DD.' })
  targetDate: string;
}
