import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { Product, ProductSchema } from './schemas/product.schema';
import { ProductsController } from './products.controller';
import { ProductsService } from './products.service';
import { ProductsRepository } from './products.repository';
import { OutboxRepository } from '../outbox/outbox.repository';
import {
  OutboxEvent,
  OutboxEventSchema,
} from '../outbox/schemas/outbox-event.schema';
import { TransactionRunner } from 'src/common/transaction.runner';
import { CatalogPersistenceModule } from '../catalog/catalog-persistence.module';

@Module({
  imports: [
    CatalogPersistenceModule,
    MongooseModule.forFeature([
      { name: Product.name, schema: ProductSchema },
      { name: OutboxEvent.name, schema: OutboxEventSchema },
    ]),
  ],
  controllers: [ProductsController],
  providers: [
    ProductsService,
    ProductsRepository,
    OutboxRepository,
    TransactionRunner,
  ],
  exports: [ProductsRepository],
})
export class ProductsModule {}
