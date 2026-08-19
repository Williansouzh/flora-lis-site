import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { DeliveryZonesModule } from '../delivery-zones/delivery-zones.module';
import { OutboxRepository } from '../outbox/outbox.repository';
import {
  OutboxEvent,
  OutboxEventSchema,
} from '../outbox/schemas/outbox-event.schema';
import { SettingsModule } from '../settings/settings.module';
import {
  DeliveryCapacityController,
  DeliveryPromisesController,
  DeliverySlotsController,
} from './delivery-capacity.controller';
import { DeliveryPromiseRepository } from './delivery-promise.repository';
import { DeliveryPromiseService } from './delivery-promise.service';
import {
  DeliveryPromise,
  DeliveryPromiseSchema,
} from './schemas/delivery-promise.schema';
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
      { name: DeliveryPromise.name, schema: DeliveryPromiseSchema },
      { name: OutboxEvent.name, schema: OutboxEventSchema },
    ]),
    DeliveryZonesModule,
    SettingsModule,
  ],
  controllers: [
    DeliveryCapacityController,
    DeliverySlotsController,
    DeliveryPromisesController,
  ],
  providers: [
    DeliveryCapacityService,
    DeliveryCapacityRepository,
    DeliveryPromiseService,
    DeliveryPromiseRepository,
    OutboxRepository,
  ],
  exports: [DeliveryCapacityService, DeliveryPromiseService],
})
export class DeliveryCapacityModule {}
