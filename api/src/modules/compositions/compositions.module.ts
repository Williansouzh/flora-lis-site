import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { TransactionRunner } from 'src/common/transaction.runner';
import { InventoryModule } from '../inventory/inventory.module';
import { OutboxRepository } from '../outbox/outbox.repository';
import { OutboxEvent, OutboxEventSchema } from '../outbox/schemas/outbox-event.schema';
import { ProductsModule } from '../products/products.module';
import { CompositionsController } from './compositions.controller';
import { CompositionsRepository } from './compositions.repository';
import { CompositionsService } from './compositions.service';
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
      { name: OutboxEvent.name, schema: OutboxEventSchema },
    ]),
    ProductsModule,
    InventoryModule,
  ],
  controllers: [CompositionsController],
  providers: [
    CompositionsService,
    CompositionsRepository,
    OutboxRepository,
    TransactionRunner,
  ],
})
export class CompositionsModule {}

