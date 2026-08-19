import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { ProductsModule } from '../products/products.module';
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
import { StockController } from './stock.controller';
import { StockService } from './stock.service';
import { StockRepository } from './stock.repository';
import { StockLotRepository } from './stock-lot.repository';
import { StockAlertsService } from './stock-alerts.service';
import { StockBalanceController } from './stock-balance.controller';
import { StockBalanceService } from './stock-balance.service';
import { StockBalancesRepository } from './stock-balances.repository';
import { StockLocationsRepository } from './stock-locations.repository';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: StockMovement.name, schema: StockMovementSchema },
      { name: StockLot.name, schema: StockLotSchema },
      { name: StockBalance.name, schema: StockBalanceSchema },
      { name: StockLocation.name, schema: StockLocationSchema },
      { name: OutboxEvent.name, schema: OutboxEventSchema },
    ]),
    ProductsModule,
    SettingsModule,
    InventoryModule,
  ],
  controllers: [StockController, StockBalanceController],
  providers: [
    StockService,
    StockRepository,
    StockLotRepository,
    StockAlertsService,
    StockBalanceService,
    StockBalancesRepository,
    StockLocationsRepository,
    OutboxRepository,
  ],
  exports: [StockService, StockBalanceService],
})
export class StockModule {}
