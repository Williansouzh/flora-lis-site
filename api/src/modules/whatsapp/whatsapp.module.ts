import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { SecretEncryptionService } from 'src/common/security/secret-encryption.service';
import { OutboxRepository } from '../outbox/outbox.repository';
import {
  OutboxEvent,
  OutboxEventSchema,
} from '../outbox/schemas/outbox-event.schema';
import { ConversationsService } from './conversations.service';
import { WhatsappConfigService } from './whatsapp-config.service';
import { WhatsappController } from './whatsapp.controller';
import { WhatsappInternalController } from './whatsapp-internal.controller';
import { WhatsappRepository } from './whatsapp.repository';
import {
  ChannelIdentity,
  ChannelIdentitySchema,
} from './schemas/channel-identity.schema';
import {
  ConversationRef,
  ConversationRefSchema,
} from './schemas/conversation-ref.schema';
import {
  WhatsappConfig,
  WhatsappConfigSchema,
} from './schemas/whatsapp-config.schema';

/**
 * Canal WhatsApp: configuração da loja e referências de conversa.
 *
 * O módulo não fala com a Meta e não cria pedido: quem conversa é o serviço
 * externo, e quem vende continua sendo o núcleo de checkout do core.
 */
@Module({
  imports: [
    MongooseModule.forFeature([
      { name: WhatsappConfig.name, schema: WhatsappConfigSchema },
      { name: ConversationRef.name, schema: ConversationRefSchema },
      { name: ChannelIdentity.name, schema: ChannelIdentitySchema },
      { name: OutboxEvent.name, schema: OutboxEventSchema },
    ]),
  ],
  controllers: [WhatsappController, WhatsappInternalController],
  providers: [
    WhatsappRepository,
    WhatsappConfigService,
    ConversationsService,
    OutboxRepository,
    SecretEncryptionService,
  ],
  exports: [WhatsappConfigService],
})
export class WhatsappModule {}
