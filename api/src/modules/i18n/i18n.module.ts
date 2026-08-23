import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import {
  TranslationOverride,
  TranslationOverrideSchema,
} from './schemas/translation-override.schema';
import { TranslationsController } from './translations.controller';
import { TranslationsService } from './translations.service';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: TranslationOverride.name, schema: TranslationOverrideSchema },
    ]),
  ],
  controllers: [TranslationsController],
  providers: [TranslationsService],
  exports: [TranslationsService],
})
export class I18nModule {}
