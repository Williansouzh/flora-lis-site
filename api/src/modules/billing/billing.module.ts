import { Module } from '@nestjs/common';
import { BillingController } from './billing.controller';
import { BillingService } from './billing.service';

/** Assinatura do SaaS (plano das lojas). TenantsModule é global. */
@Module({
  controllers: [BillingController],
  providers: [BillingService],
})
export class BillingModule {}
