import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { Product, ProductSchema } from './schemas/product.schema';
import { ProductsController } from './products.controller';
import { ProductsService } from './products.service';
import { ProductAvailabilityService } from './product-availability.service';
import { Settings, SettingsSchema } from '../settings/schemas/settings.schema';
import {
  InventoryItem,
  InventoryItemSchema,
} from '../inventory/schemas/inventory-item.schema';
import {
  StockBalance,
  StockBalanceSchema,
} from '../stock/schemas/stock-balance.schema';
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
      // Modelos lidos para compor a disponibilidade (D-012). Importar os
      // módulos deles fecharia ciclo — Settings já importa Products.
      { name: Settings.name, schema: SettingsSchema },
      { name: InventoryItem.name, schema: InventoryItemSchema },
      { name: StockBalance.name, schema: StockBalanceSchema },
    ]),
  ],
  controllers: [ProductsController],
  providers: [
    ProductsService,
    ProductAvailabilityService,
    ProductsRepository,
    OutboxRepository,
    TransactionRunner,
  ],
  exports: [ProductsRepository],
})
export class ProductsModule {}
