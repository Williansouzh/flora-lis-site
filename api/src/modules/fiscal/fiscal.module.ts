import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { SecretEncryptionService } from 'src/common/security/secret-encryption.service';
import { Product, ProductSchema } from '../products/schemas/product.schema';
import { Order, OrderSchema } from '../orders/schemas/order.schema';
import { OutboxEvent, OutboxEventSchema } from '../outbox/schemas/outbox-event.schema';
import { OutboxRepository } from '../outbox/outbox.repository';
import { FiscalProfile, FiscalProfileSchema } from './schemas/fiscal-profile.schema';
import { FiscalController } from './fiscal.controller';
import { FiscalProfileService } from './fiscal-profile.service';
import { FiscalProviderService } from './fiscal-provider.service';
import { FiscalService } from './fiscal.service';

@Module({
  imports: [MongooseModule.forFeature([
    { name: FiscalProfile.name, schema: FiscalProfileSchema },
    { name: Product.name, schema: ProductSchema },
    { name: Order.name, schema: OrderSchema },
    { name: OutboxEvent.name, schema: OutboxEventSchema },
  ])],
  controllers: [FiscalController],
  providers: [FiscalProfileService, FiscalProviderService, FiscalService, SecretEncryptionService, OutboxRepository],
  exports: [FiscalProfileService, FiscalService],
})
export class FiscalModule {}
