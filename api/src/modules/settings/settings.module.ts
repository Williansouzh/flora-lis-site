import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { ProductsModule } from '../products/products.module';
import { Settings, SettingsSchema } from './schemas/settings.schema';
import { SettingsController } from './settings.controller';
import { SettingsService } from './settings.service';
import { DailyPickController } from './daily-pick.controller';
import { DailyPickService } from './daily-pick.service';
import { SecretEncryptionService } from 'src/common/security/secret-encryption.service';

@Module({
  imports: [
    MongooseModule.forFeature([{ name: Settings.name, schema: SettingsSchema }]),
    // Para resolver o produto do "arranjo do dia". Sem ciclo: ProductsModule
    // não depende de Settings (o limite de plano vem do TenantsModule global).
    ProductsModule,
  ],
  controllers: [SettingsController, DailyPickController],
  providers: [SettingsService, DailyPickService, SecretEncryptionService],
  exports: [SettingsService],
})
export class SettingsModule {}
