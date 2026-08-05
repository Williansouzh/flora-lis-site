import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { CommercialController } from './commercial.controller';
import { CommercialService } from './commercial.service';
import { FlowerClubService } from './flower-club.service';
import { TenantsModule } from '../tenants/tenants.module';
import { FinanceModule } from '../finance/finance.module';
import { EventProposal, EventProposalSchema, FlowerSubscription, FlowerSubscriptionPlan, FlowerSubscriptionPlanSchema, FlowerSubscriptionSchema } from './schemas/commercial.schema';

@Module({
  imports: [MongooseModule.forFeature([
    { name: FlowerSubscriptionPlan.name, schema: FlowerSubscriptionPlanSchema },
    { name: FlowerSubscription.name, schema: FlowerSubscriptionSchema },
    { name: EventProposal.name, schema: EventProposalSchema },
  ]), FinanceModule, TenantsModule],
  controllers: [CommercialController],
  providers: [CommercialService, FlowerClubService],
  exports: [FlowerClubService],
})
export class CommercialModule {}
