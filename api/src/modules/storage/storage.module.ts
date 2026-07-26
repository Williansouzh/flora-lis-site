import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { StorageController } from './storage.controller';
import { StorageUsageService } from './storage-usage.service';
import {
  TenantStorage,
  TenantStorageSchema,
} from './schemas/tenant-storage.schema';

/**
 * Contador de storage por loja. O TenantsService (quota por plano) vem do
 * TenantsModule @Global, então basta registrar a feature do contador.
 */
@Module({
  imports: [
    MongooseModule.forFeature([
      { name: TenantStorage.name, schema: TenantStorageSchema },
    ]),
  ],
  controllers: [StorageController],
  providers: [StorageUsageService],
})
export class StorageModule {}
