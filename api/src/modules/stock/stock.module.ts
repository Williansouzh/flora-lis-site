import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { ProductsModule } from '../products/products.module';
import { SettingsModule } from '../settings/settings.module';
import {
  StockMovement,
  StockMovementSchema,
} from './schemas/stock-movement.schema';
import { StockLot, StockLotSchema } from './schemas/stock-lot.schema';
import { StockController } from './stock.controller';
import { StockService } from './stock.service';
import { StockRepository } from './stock.repository';
import { StockLotRepository } from './stock-lot.repository';
import { StockAlertsService } from './stock-alerts.service';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: StockMovement.name, schema: StockMovementSchema },
      { name: StockLot.name, schema: StockLotSchema },
    ]),
    ProductsModule,
    SettingsModule,
  ],
  controllers: [StockController],
  providers: [StockService, StockRepository, StockLotRepository, StockAlertsService],
  exports: [StockService],
})
export class StockModule {}
