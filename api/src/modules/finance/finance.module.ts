import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { OutboxRepository } from '../outbox/outbox.repository';
import { OutboxEvent, OutboxEventSchema } from '../outbox/schemas/outbox-event.schema';
import { Product, ProductSchema } from '../products/schemas/product.schema';
import { StockModule } from '../stock/stock.module';
import { FinanceController } from './finance.controller';
import { FinanceService } from './finance.service';
import { FinancePurchaseService } from './finance-purchase.service';
import { FinanceQueryService } from './finance-query.service';
import {
  CashAccount, CashAccountSchema, FinancialCategory, FinancialCategorySchema,
  FinancialEntry, FinancialEntrySchema, FinancialSettlement, FinancialSettlementSchema,
  PurchaseOrder, PurchaseOrderSchema, Supplier, SupplierSchema,
} from './schemas/finance.schema';
import { GoodsReceipt, GoodsReceiptSchema } from './schemas/goods-receipt.schema';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: Supplier.name, schema: SupplierSchema },
      { name: FinancialCategory.name, schema: FinancialCategorySchema },
      { name: CashAccount.name, schema: CashAccountSchema },
      { name: FinancialEntry.name, schema: FinancialEntrySchema },
      { name: FinancialSettlement.name, schema: FinancialSettlementSchema },
      { name: PurchaseOrder.name, schema: PurchaseOrderSchema },
      { name: Product.name, schema: ProductSchema },
      { name: GoodsReceipt.name, schema: GoodsReceiptSchema },
      { name: OutboxEvent.name, schema: OutboxEventSchema },
    ]),
    StockModule,
  ],
  controllers: [FinanceController],
  providers: [
    FinanceService,
    FinancePurchaseService,
    FinanceQueryService,
    OutboxRepository,
  ],
  exports: [FinanceService],
})
export class FinanceModule {}
