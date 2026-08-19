import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { DeliveryZonesModule } from '../delivery-zones/delivery-zones.module';
import { OutboxRepository } from '../outbox/outbox.repository';
import {
  OutboxEvent,
  OutboxEventSchema,
} from '../outbox/schemas/outbox-event.schema';
import {
  DeliveryCapacityController,
  DeliverySlotsController,
} from './delivery-capacity.controller';
import { DeliveryCapacityRepository } from './delivery-capacity.repository';
import { DeliveryCapacityService } from './delivery-capacity.service';
import {
  DeliveryCapacityRule,
  DeliveryCapacityRuleSchema,
} from './schemas/delivery-capacity-rule.schema';
import {
  DeliverySlot,
  DeliverySlotSchema,
} from './schemas/delivery-slot.schema';
import {
  SlotReservation,
  SlotReservationSchema,
} from './schemas/slot-reservation.schema';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: DeliveryCapacityRule.name, schema: DeliveryCapacityRuleSchema },
      { name: DeliverySlot.name, schema: DeliverySlotSchema },
      { name: SlotReservation.name, schema: SlotReservationSchema },
      { name: OutboxEvent.name, schema: OutboxEventSchema },
    ]),
    DeliveryZonesModule,
  ],
  controllers: [DeliveryCapacityController, DeliverySlotsController],
  providers: [
    DeliveryCapacityService,
    DeliveryCapacityRepository,
    OutboxRepository,
  ],
  exports: [DeliveryCapacityService],
})
export class DeliveryCapacityModule {}
