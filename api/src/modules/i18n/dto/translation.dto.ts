import { ApiProperty } from '@nestjs/swagger';
import { IsIn, IsString, Length, MaxLength } from 'class-validator';
import { SUPPORTED_LOCALES, type Locale } from 'src/common/i18n/locales';

export class UpsertTranslationDto {
  @ApiProperty({ enum: SUPPORTED_LOCALES })
  @IsIn(SUPPORTED_LOCALES as unknown as string[])
  locale: Locale;

  @ApiProperty({ example: 'admin.orders.title' })
  @IsString()
  @Length(1, 200)
  key: string;

  @ApiProperty({ description: 'Mensagem ICU.' })
  @IsString()
  @MaxLength(2000)
  value: string;

  @ApiProperty({
    description:
      'Hash do texto do baseline, calculado pelo BFF. Serve para detectar ' +
      'depois que o original mudou e a tradução envelheceu.',
  })
  @IsString()
  @Length(1, 64)
  baselineHash: string;
}
