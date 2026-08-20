import { Global, Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { MongooseModule } from '@nestjs/mongoose';
import { CapabilityGuard } from 'src/common/guards/capability.guard';
import { OutboxRepository } from '../outbox/outbox.repository';
import {
  OutboxEvent,
  OutboxEventSchema,
} from '../outbox/schemas/outbox-event.schema';
import { UsersModule } from '../users/users.module';
import { AccessController } from './access.controller';
import { AccessRepository } from './access.repository';
import { AccessService } from './access.service';
import {
  PermissionGrant,
  PermissionGrantSchema,
} from './schemas/permission-grant.schema';

/**
 * Autorização por capability.
 *
 * `@Global` porque o guard é global: qualquer rota pode exigir uma capability
 * sem que o módulo dela precise importar este. O `APP_GUARD` é registrado
 * aqui para que o guard resolva o `AccessService` no contexto certo.
 */
@Global()
@Module({
  imports: [
    MongooseModule.forFeature([
      { name: PermissionGrant.name, schema: PermissionGrantSchema },
      { name: OutboxEvent.name, schema: OutboxEventSchema },
    ]),
    UsersModule,
  ],
  controllers: [AccessController],
  providers: [
    AccessRepository,
    AccessService,
    OutboxRepository,
    { provide: APP_GUARD, useClass: CapabilityGuard },
  ],
  exports: [AccessService],
})
export class AccessModule {}
