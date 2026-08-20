import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { SecretEncryptionService } from 'src/common/security/secret-encryption.service';
import { CommunicationsModule } from '../communications/communications.module';
import { IntegrationsController } from './integrations.controller';
import { IntegrationsService } from './integrations.service';
import { IntegrationConfig, IntegrationConfigSchema } from './schemas/integration-config.schema';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: IntegrationConfig.name, schema: IntegrationConfigSchema },
    ]),
    CommunicationsModule,
  ],
  controllers: [IntegrationsController],
  providers: [IntegrationsService, SecretEncryptionService],
  exports: [IntegrationsService],
})
export class IntegrationsModule {}
