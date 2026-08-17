import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { CompositionsRepository } from './compositions.repository';
import {
  CompositionTemplate,
  CompositionTemplateSchema,
} from './schemas/composition-template.schema';
import {
  CompositionVersion,
  CompositionVersionSchema,
} from './schemas/composition-version.schema';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: CompositionTemplate.name, schema: CompositionTemplateSchema },
      { name: CompositionVersion.name, schema: CompositionVersionSchema },
    ]),
  ],
  providers: [CompositionsRepository],
  exports: [CompositionsRepository],
})
export class CompositionsPersistenceModule {}
