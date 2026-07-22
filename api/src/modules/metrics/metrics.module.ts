import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { Order, OrderSchema } from '../orders/schemas/order.schema';
import { Product, ProductSchema } from '../products/schemas/product.schema';
import {
  StockMovement,
  StockMovementSchema,
} from '../stock/schemas/stock-movement.schema';
import { StockLot, StockLotSchema } from '../stock/schemas/stock-lot.schema';
import { Review, ReviewSchema } from '../reviews/schemas/review.schema';
import { MetricsController } from './metrics.controller';
import { StorefrontStatsController } from './storefront-stats.controller';
import { MetricsService } from './metrics.service';

/**
 * KPIs de leitura — registra os models que agrega (Order, Product, lotes e
 * movimentos). Só faz aggregation; não muda estado de nenhum domínio.
 */
@Module({
  imports: [
    MongooseModule.forFeature([
      { name: Order.name, schema: OrderSchema },
      { name: Product.name, schema: ProductSchema },
      { name: StockMovement.name, schema: StockMovementSchema },
      { name: StockLot.name, schema: StockLotSchema },
      { name: Review.name, schema: ReviewSchema },
    ]),
  ],
  controllers: [MetricsController, StorefrontStatsController],
  providers: [MetricsService],
})
export class MetricsModule {}
