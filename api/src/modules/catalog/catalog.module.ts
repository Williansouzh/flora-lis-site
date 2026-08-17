import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { TransactionRunner } from 'src/common/transaction.runner';
import { OutboxRepository } from '../outbox/outbox.repository';
import { OutboxEvent, OutboxEventSchema } from '../outbox/schemas/outbox-event.schema';
import { ProductsModule } from '../products/products.module';
import { CatalogPersistenceModule } from './catalog-persistence.module';
import { CatalogService } from './catalog.service';
import { CategoriesController } from './categories.controller';
import { CollectionsController } from './collections.controller';

@Module({
  imports: [
    CatalogPersistenceModule,
    ProductsModule,
    MongooseModule.forFeature([
      { name: OutboxEvent.name, schema: OutboxEventSchema },
    ]),
  ],
  controllers: [CategoriesController, CollectionsController],
  providers: [CatalogService, OutboxRepository, TransactionRunner],
})
export class CatalogModule {}

