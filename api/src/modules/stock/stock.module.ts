import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { ProductsModule } from '../products/products.module';
import { Product, ProductSchema } from '../products/schemas/product.schema';
import { SettingsModule } from '../settings/settings.module';
import { InventoryModule } from '../inventory/inventory.module';
import { OutboxRepository } from '../outbox/outbox.repository';
import {
  OutboxEvent,
  OutboxEventSchema,
} from '../outbox/schemas/outbox-event.schema';
import {
  StockMovement,
  StockMovementSchema,
} from './schemas/stock-movement.schema';
import { StockLot, StockLotSchema } from './schemas/stock-lot.schema';
import {
  StockBalance,
  StockBalanceSchema,
} from './schemas/stock-balance.schema';
import {
  StockLocation,
  StockLocationSchema,
} from './schemas/stock-location.schema';
import {
  StockReconciliationRun,
  StockReconciliationRunSchema,
} from './schemas/stock-reconciliation-run.schema';
import {
  StockDiscrepancy,
  StockDiscrepancySchema,
} from './schemas/stock-discrepancy.schema';
import {
  StockReservation,
  StockReservationSchema,
} from './schemas/stock-reservation.schema';
import {
  LotAllocation,
  LotAllocationSchema,
} from './schemas/lot-allocation.schema';
import { StockController } from './stock.controller';
import { StockService } from './stock.service';
import { StockRepository } from './stock.repository';
import { StockLotRepository } from './stock-lot.repository';
import { StockAlertsService } from './stock-alerts.service';
import { StockBalanceController } from './stock-balance.controller';
import { StockBalanceService } from './stock-balance.service';
import { StockBalancesRepository } from './stock-balances.repository';
import { StockLocationsRepository } from './stock-locations.repository';
import { StockReconciliationController } from './stock-reconciliation.controller';
import { StockReconciliationRepository } from './stock-reconciliation.repository';
import { StockReconciliationService } from './stock-reconciliation.service';
import { StockReservationController } from './stock-reservation.controller';
import { InventorySourceController } from './inventory-source.controller';
import { InventorySourceService } from './inventory-source.service';
import { StockReservationService } from './stock-reservation.service';
import { StockReservationsRepository } from './stock-reservations.repository';
import { StockAllocationService } from './stock-allocation.service';
import { LotAllocationsRepository } from './lot-allocations.repository';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: StockMovement.name, schema: StockMovementSchema },
      { name: StockLot.name, schema: StockLotSchema },
      { name: StockBalance.name, schema: StockBalanceSchema },
      { name: StockLocation.name, schema: StockLocationSchema },
      { name: OutboxEvent.name, schema: OutboxEventSchema },
      {
        name: StockReconciliationRun.name,
        schema: StockReconciliationRunSchema,
      },
      { name: StockDiscrepancy.name, schema: StockDiscrepancySchema },
      { name: StockReservation.name, schema: StockReservationSchema },
      { name: LotAllocation.name, schema: LotAllocationSchema },
      { name: Product.name, schema: ProductSchema },
    ]),
    ProductsModule,
    SettingsModule,
    InventoryModule,
  ],
  controllers: [
    StockController,
    StockBalanceController,
    StockReconciliationController,
    StockReservationController,
    InventorySourceController,
  ],
  providers: [
    StockService,
    StockRepository,
    StockLotRepository,
    StockAlertsService,
    StockBalanceService,
    StockBalancesRepository,
    StockLocationsRepository,
    StockReconciliationService,
    StockReconciliationRepository,
    StockReservationService,
    StockReservationsRepository,
    StockAllocationService,
    LotAllocationsRepository,
    OutboxRepository,
    InventorySourceService,
  ],
  exports: [
    StockService,
    StockBalanceService,
    StockReservationService,
    InventorySourceService,
  ],
})
export class StockModule {}
