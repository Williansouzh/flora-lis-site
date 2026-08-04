import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { SettingsModule } from '../settings/settings.module';
import {
  CustomOrderRequest,
  CustomOrderRequestSchema,
} from './schemas/custom-order-request.schema';
import { CustomOrdersController } from './custom-orders.controller';
import { CustomOrdersService } from './custom-orders.service';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: CustomOrderRequest.name, schema: CustomOrderRequestSchema },
    ]),
    SettingsModule,
  ],
  controllers: [CustomOrdersController],
  providers: [CustomOrdersService],
  exports: [CustomOrdersService],
})
export class CustomOrdersModule {}
