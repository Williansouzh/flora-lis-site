import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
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
    ]),
    StockModule,
  ],
  controllers: [FinanceController],
  providers: [FinanceService, FinancePurchaseService, FinanceQueryService],
  exports: [FinanceService],
})
export class FinanceModule {}
