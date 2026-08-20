import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { OutboxRepository } from '../outbox/outbox.repository';
import {
  OutboxEvent,
  OutboxEventSchema,
} from '../outbox/schemas/outbox-event.schema';
import { StateTransitionsModule } from '../state-transitions/state-transitions.module';
import { StockModule } from '../stock/stock.module';
import { ProductionController } from './production.controller';
import { ProductionRepository } from './production.repository';
import { ProductionService } from './production.service';
import {
  AssemblyJob,
  AssemblyJobSchema,
} from './schemas/assembly-job.schema';
import {
  MaterialAllocation,
  MaterialAllocationSchema,
} from './schemas/material-allocation.schema';
import {
  MaterialConsumption,
  MaterialConsumptionSchema,
} from './schemas/material-consumption.schema';
import {
  WasteRecord,
  WasteRecordSchema,
} from './schemas/waste-record.schema';

/**
 * Produção. Depende de estoque (para separar material) e do kernel de
 * transições, mas não conhece pedidos: quem planeja um job a partir da venda é
 * o checkout, passando a receita já congelada.
 */
@Module({
  imports: [
    MongooseModule.forFeature([
      { name: AssemblyJob.name, schema: AssemblyJobSchema },
      { name: MaterialAllocation.name, schema: MaterialAllocationSchema },
      { name: MaterialConsumption.name, schema: MaterialConsumptionSchema },
      { name: WasteRecord.name, schema: WasteRecordSchema },
      { name: OutboxEvent.name, schema: OutboxEventSchema },
    ]),
    StateTransitionsModule,
    StockModule,
  ],
  controllers: [ProductionController],
  providers: [ProductionService, ProductionRepository, OutboxRepository],
  exports: [ProductionService],
})
export class ProductionModule {}
