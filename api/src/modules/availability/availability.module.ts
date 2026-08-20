import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { CompositionsPersistenceModule } from '../compositions/compositions-persistence.module';
import { InventoryModule } from '../inventory/inventory.module';
import { OutboxRepository } from '../outbox/outbox.repository';
import {
  OutboxEvent,
  OutboxEventSchema,
} from '../outbox/schemas/outbox-event.schema';
import { StockModule } from '../stock/stock.module';
import { AvailabilityController } from './availability.controller';
import { AvailabilityRepository } from './availability.repository';
import { AvailabilityService } from './availability.service';
import {
  AvailabilityQuote,
  AvailabilityQuoteSchema,
} from './schemas/availability-quote.schema';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: AvailabilityQuote.name, schema: AvailabilityQuoteSchema },
      { name: OutboxEvent.name, schema: OutboxEventSchema },
    ]),
    CompositionsPersistenceModule,
    InventoryModule,
    StockModule,
  ],
  controllers: [AvailabilityController],
  providers: [AvailabilityService, AvailabilityRepository, OutboxRepository],
  exports: [AvailabilityService],
})
export class AvailabilityModule {}
