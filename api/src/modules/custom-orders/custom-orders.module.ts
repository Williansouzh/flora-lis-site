import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { SettingsModule } from '../settings/settings.module';
import {
  CustomOrderRequest,
  CustomOrderRequestSchema,
} from './schemas/custom-order-request.schema';
import { OutboxRepository } from '../outbox/outbox.repository';
import {
  OutboxEvent,
  OutboxEventSchema,
} from '../outbox/schemas/outbox-event.schema';
import { CustomOrdersController } from './custom-orders.controller';
import { CustomOrdersService } from './custom-orders.service';
import {
  CustomQuoteCommandsController,
  CustomQuoteResponseController,
  CustomQuotesController,
} from './custom-quotes.controller';
import { CustomQuotesRepository } from './custom-quotes.repository';
import { CustomQuotesService } from './custom-quotes.service';
import { CustomQuote, CustomQuoteSchema } from './schemas/custom-quote.schema';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: CustomOrderRequest.name, schema: CustomOrderRequestSchema },
      { name: CustomQuote.name, schema: CustomQuoteSchema },
      { name: OutboxEvent.name, schema: OutboxEventSchema },
    ]),
    SettingsModule,
  ],
  controllers: [
    CustomOrdersController,
    CustomQuotesController,
    CustomQuoteCommandsController,
    CustomQuoteResponseController,
  ],
  providers: [
    CustomOrdersService,
    CustomQuotesService,
    CustomQuotesRepository,
    OutboxRepository,
  ],
  exports: [CustomOrdersService, CustomQuotesService],
})
export class CustomOrdersModule {}
