import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { OutboxRepository } from '../outbox/outbox.repository';
import {
  OutboxEvent,
  OutboxEventSchema,
} from '../outbox/schemas/outbox-event.schema';
import { StateTransitionsModule } from '../state-transitions/state-transitions.module';
import { FulfillmentRepository } from './fulfillment.repository';
import { FulfillmentService } from './fulfillment.service';
import {
  DeliveryTask,
  DeliveryTaskSchema,
} from './schemas/delivery-task.schema';
import {
  Fulfillment,
  FulfillmentSchema,
} from './schemas/fulfillment.schema';

/**
 * Execução separada da venda. Não conhece o módulo de pedidos de propósito:
 * quem projeta o estado da execução no `Order` é o orquestrador do lado de
 * Sales, e essa é a única direção permitida.
 */
@Module({
  imports: [
    MongooseModule.forFeature([
      { name: Fulfillment.name, schema: FulfillmentSchema },
      { name: DeliveryTask.name, schema: DeliveryTaskSchema },
      { name: OutboxEvent.name, schema: OutboxEventSchema },
    ]),
    StateTransitionsModule,
  ],
  providers: [FulfillmentService, FulfillmentRepository, OutboxRepository],
  exports: [FulfillmentService],
})
export class FulfillmentModule {}
