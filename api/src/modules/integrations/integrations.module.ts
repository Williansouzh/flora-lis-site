import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { SecretEncryptionService } from 'src/common/security/secret-encryption.service';
import { IntegrationsController } from './integrations.controller';
import { IntegrationsService } from './integrations.service';
import { IntegrationConfig, IntegrationConfigSchema } from './schemas/integration-config.schema';

@Module({
  imports: [MongooseModule.forFeature([{ name: IntegrationConfig.name, schema: IntegrationConfigSchema }])],
  controllers: [IntegrationsController],
  providers: [IntegrationsService, SecretEncryptionService],
  exports: [IntegrationsService],
})
export class IntegrationsModule {}
