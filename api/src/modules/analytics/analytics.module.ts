import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { CronLockService } from 'src/common/scheduling/cron-lock.service';
import { CronLock, CronLockSchema } from 'src/common/scheduling/schemas/cron-lock.schema';
import { Order, OrderSchema } from '../orders/schemas/order.schema';
import {
  WasteRecord,
  WasteRecordSchema,
} from '../production/schemas/waste-record.schema';
import {
  MaterialConsumption,
  MaterialConsumptionSchema,
} from '../production/schemas/material-consumption.schema';
import {
  AssemblyJob,
  AssemblyJobSchema,
} from '../production/schemas/assembly-job.schema';
import {
  DeliveryPromise,
  DeliveryPromiseSchema,
} from '../delivery-capacity/schemas/delivery-promise.schema';
import {
  Fulfillment,
  FulfillmentSchema,
} from '../fulfillment/schemas/fulfillment.schema';
import {
  StateTransition,
  StateTransitionSchema,
} from '../state-transitions/schemas/state-transition.schema';
import { AnalyticsController } from './analytics.controller';
import { AnalyticsProjectionService } from './analytics-projection.service';
import { AnalyticsRepository } from './analytics.repository';
import {
  OperationalDaily,
  OperationalDailySchema,
} from './schemas/operational-daily.schema';
import {
  ProjectionCursor,
  ProjectionCursorSchema,
} from './schemas/projection-cursor.schema';

/**
 * Projections operacionais. Lê os fatos das outras áreas para reconstruir e
 * consome os eventos delas para o dia corrente — e não escreve em nenhuma.
 */
@Module({
  imports: [
    MongooseModule.forFeature([
      { name: OperationalDaily.name, schema: OperationalDailySchema },
      { name: ProjectionCursor.name, schema: ProjectionCursorSchema },
      { name: Order.name, schema: OrderSchema },
      { name: WasteRecord.name, schema: WasteRecordSchema },
      { name: MaterialConsumption.name, schema: MaterialConsumptionSchema },
      { name: AssemblyJob.name, schema: AssemblyJobSchema },
      { name: DeliveryPromise.name, schema: DeliveryPromiseSchema },
      { name: Fulfillment.name, schema: FulfillmentSchema },
      { name: StateTransition.name, schema: StateTransitionSchema },
      { name: CronLock.name, schema: CronLockSchema },
    ]),
  ],
  controllers: [AnalyticsController],
  providers: [
    AnalyticsRepository,
    AnalyticsProjectionService,
    CronLockService,
  ],
  exports: [AnalyticsProjectionService],
})
export class AnalyticsModule {}
