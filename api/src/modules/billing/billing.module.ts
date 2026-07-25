import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { UsersModule } from '../users/users.module';
import { BillingController } from './billing.controller';
import { BillingService } from './billing.service';
import { BillingDunningService } from './billing-dunning.service';
import { BillingEventService } from './billing-event.service';
import {
  BillingEvent,
  BillingEventSchema,
} from './schemas/billing-event.schema';

/** Assinatura do SaaS (plano das lojas). TenantsModule é global. */
@Module({
  imports: [
    UsersModule,
    MongooseModule.forFeature([
      { name: BillingEvent.name, schema: BillingEventSchema },
    ]),
  ],
  controllers: [BillingController],
  providers: [BillingService, BillingDunningService, BillingEventService],
})
export class BillingModule {}
