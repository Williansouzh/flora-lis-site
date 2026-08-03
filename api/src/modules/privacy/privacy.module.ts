import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { TransactionRunner } from 'src/common/transaction.runner';
import {
  Customer,
  CustomerSchema,
} from '../customers/schemas/customer.schema';
import { Order, OrderSchema } from '../orders/schemas/order.schema';
import {
  Registration,
  RegistrationSchema,
} from '../events/schemas/registration.schema';
import { PrivacyController } from './privacy.controller';
import { PrivacyService } from './privacy.service';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: Customer.name, schema: CustomerSchema },
      { name: Order.name, schema: OrderSchema },
      { name: Registration.name, schema: RegistrationSchema },
    ]),
  ],
  controllers: [PrivacyController],
  providers: [PrivacyService, TransactionRunner],
})
export class PrivacyModule {}
