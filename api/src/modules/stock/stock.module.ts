import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { ProductsModule } from '../products/products.module';
import {
  StockMovement,
  StockMovementSchema,
} from './schemas/stock-movement.schema';
import { StockLot, StockLotSchema } from './schemas/stock-lot.schema';
import { StockController } from './stock.controller';
import { StockService } from './stock.service';
import { StockRepository } from './stock.repository';
import { StockLotRepository } from './stock-lot.repository';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: StockMovement.name, schema: StockMovementSchema },
      { name: StockLot.name, schema: StockLotSchema },
    ]),
    ProductsModule,
  ],
  controllers: [StockController],
  providers: [StockService, StockRepository, StockLotRepository],
  exports: [StockService],
})
export class StockModule {}
