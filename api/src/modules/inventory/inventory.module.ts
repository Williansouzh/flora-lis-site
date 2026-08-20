import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { TransactionRunner } from 'src/common/transaction.runner';
import { OutboxRepository } from '../outbox/outbox.repository';
import {
  OutboxEvent,
  OutboxEventSchema,
} from '../outbox/schemas/outbox-event.schema';
import { ProductsModule } from '../products/products.module';
import { InventoryController } from './inventory.controller';
import { InventoryItemsRepository } from './inventory-items.repository';
import { InventoryService } from './inventory.service';
import {
  InventoryItem,
  InventoryItemSchema,
} from './schemas/inventory-item.schema';
import {
  VariantInventoryLink,
  VariantInventoryLinkSchema,
} from './schemas/variant-inventory-link.schema';
import { VariantInventoryLinksRepository } from './variant-inventory-links.repository';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: InventoryItem.name, schema: InventoryItemSchema },
      {
        name: VariantInventoryLink.name,
        schema: VariantInventoryLinkSchema,
      },
      { name: OutboxEvent.name, schema: OutboxEventSchema },
    ]),
    ProductsModule,
  ],
  controllers: [InventoryController],
  providers: [
    InventoryService,
    InventoryItemsRepository,
    VariantInventoryLinksRepository,
    OutboxRepository,
    TransactionRunner,
  ],
  exports: [
    InventoryService,
    InventoryItemsRepository,
    VariantInventoryLinksRepository,
  ],
})
export class InventoryModule {}

