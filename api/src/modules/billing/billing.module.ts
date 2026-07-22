import { Module } from '@nestjs/common';
import { UsersModule } from '../users/users.module';
import { BillingController } from './billing.controller';
import { BillingService } from './billing.service';
import { BillingDunningService } from './billing-dunning.service';

/** Assinatura do SaaS (plano das lojas). TenantsModule é global. */
@Module({
  imports: [UsersModule],
  controllers: [BillingController],
  providers: [BillingService, BillingDunningService],
})
export class BillingModule {}
