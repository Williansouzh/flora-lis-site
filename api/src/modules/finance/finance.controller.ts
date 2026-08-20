import { Body, Controller, Get, Param, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from 'src/common/decorators/current-user.decorator';
import { Roles } from 'src/common/decorators/roles.decorator';
import type { AuthenticatedUser } from 'src/common/roles';
import {
  CreateEntryDto, CreatePurchaseDto, CreateSupplierDto, ReceivePurchaseDto,
  ReverseSettlementDto, SettleEntryDto,
} from './dto/finance.dto';
import { FinanceService } from './finance.service';
import { PlanFeature } from 'src/common/decorators/plan-feature.decorator';

@ApiTags('finance')
@ApiBearerAuth()
@Roles('master', 'gerente', 'superadmin')
@PlanFeature('allowFinance')
@Controller('finance')
export class FinanceController {
  constructor(private readonly service: FinanceService) {}

  @Get('configuration') configuration() { return this.service.configuration(); }
  @Get('dashboard') dashboard() { return this.service.dashboard(); }
  @Get('cash-flow') cashFlow(@Query('from') from?: string, @Query('to') to?: string) {
    const now = new Date();
    return this.service.cashFlow(
      from ? new Date(from) : new Date(now.getFullYear(), now.getMonth(), 1),
      to ? new Date(to) : new Date(now.getFullYear(), now.getMonth() + 3, 0),
    );
  }
  @Get('entries') entries(@Query('direction') direction?: string, @Query('status') status?: string) {
    return this.service.listEntries({ direction, status });
  }
  @Post('entries') createEntry(@Body() dto: CreateEntryDto, @CurrentUser() user: AuthenticatedUser) {
    return this.service.createEntry(dto, user.name);
  }
  @Post('entries/:id/settlements')
  settle(@Param('id') id: string, @Body() dto: SettleEntryDto, @CurrentUser() user: AuthenticatedUser) {
    return this.service.settleEntry(id, dto, user.name);
  }
  @Post('settlements/:id/reverse')
  reverse(@Param('id') id: string, @Body() dto: ReverseSettlementDto, @CurrentUser() user: AuthenticatedUser) {
    return this.service.reverseSettlement(id, dto, user.name);
  }
  @Post('entries/:id/cancel')
  cancel(@Param('id') id: string, @Body('reason') reason: string) { return this.service.cancelEntry(id, reason); }

  @Get('suppliers') suppliers() { return this.service.listSuppliers(); }
  @Post('suppliers') createSupplier(@Body() dto: CreateSupplierDto) { return this.service.createSupplier(dto); }
  @Post('suppliers/:id/archive') archiveSupplier(@Param('id') id: string) { return this.service.archiveSupplier(id); }

  @Get('purchases') purchases() { return this.service.listPurchases(); }
  @Get('purchases/suggestions') purchaseSuggestions() { return this.service.purchaseSuggestions(); }
  @Get('purchases/:id/receipts') purchaseReceipts(@Param('id') id: string) {
    return this.service.purchaseReceipts(id);
  }
  @Post('purchases') createPurchase(@Body() dto: CreatePurchaseDto, @CurrentUser() user: AuthenticatedUser) {
    return this.service.createPurchase(dto, user.name);
  }
  @Post('purchases/:id/order') orderPurchase(@Param('id') id: string) { return this.service.orderPurchase(id); }
  @Post('purchases/:id/receive')
  receivePurchase(@Param('id') id: string, @Body() dto: ReceivePurchaseDto, @CurrentUser() user: AuthenticatedUser) {
    return this.service.receivePurchase(id, dto, user.name);
  }
}
