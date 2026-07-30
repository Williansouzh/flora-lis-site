import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { Order, OrderSchema } from '../orders/schemas/order.schema';
import { CrmController } from './crm.controller';
import { CrmService } from './crm.service';
import { CustomerReminder, CustomerReminderSchema } from './schemas/customer-reminder.schema';

@Module({
  imports: [MongooseModule.forFeature([
    { name: CustomerReminder.name, schema: CustomerReminderSchema },
    { name: Order.name, schema: OrderSchema },
  ])],
  controllers: [CrmController],
  providers: [CrmService],
})
export class CrmModule {}
