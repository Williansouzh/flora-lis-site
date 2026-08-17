import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { TransactionRunner } from 'src/common/transaction.runner';
import { InventoryModule } from '../inventory/inventory.module';
import { OutboxRepository } from '../outbox/outbox.repository';
import { OutboxEvent, OutboxEventSchema } from '../outbox/schemas/outbox-event.schema';
import { ProductsModule } from '../products/products.module';
import { CompositionsController } from './compositions.controller';
import { CompositionsService } from './compositions.service';
import { CompositionsPersistenceModule } from './compositions-persistence.module';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: OutboxEvent.name, schema: OutboxEventSchema },
    ]),
    CompositionsPersistenceModule,
    ProductsModule,
    InventoryModule,
  ],
  controllers: [CompositionsController],
  providers: [
    CompositionsService,
    OutboxRepository,
    TransactionRunner,
  ],
})
export class CompositionsModule {}
