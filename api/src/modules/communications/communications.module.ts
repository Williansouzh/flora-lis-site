import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { SecretEncryptionService } from 'src/common/security/secret-encryption.service';
import { MailModule } from '../mail/mail.module';
import { Order, OrderSchema } from '../orders/schemas/order.schema';
import { OutboxRepository } from '../outbox/outbox.repository';
import {
  OutboxEvent,
  OutboxEventSchema,
} from '../outbox/schemas/outbox-event.schema';
import {
  DeliveryLogController,
  NotificationTemplatesController,
} from './communications.controller';
import { DeliveryLogRepository } from './delivery-log.repository';
import { NotificationDeliveryService } from './notification-delivery.service';
import { NotificationTemplatesRepository } from './notification-templates.repository';
import { NotificationTemplatesService } from './notification-templates.service';
import { NotificationsRepository } from './notifications.repository';
import { WebhookDispatcherService } from './webhook-dispatcher.service';
import { WebhooksRepository } from './webhooks.repository';
import {
  DeliveryAttempt,
  DeliveryAttemptSchema,
} from './schemas/delivery-attempt.schema';
import {
  Notification,
  NotificationSchema,
} from './schemas/notification.schema';
import {
  NotificationTemplate,
  NotificationTemplateSchema,
} from './schemas/notification-template.schema';
import {
  WebhookDelivery,
  WebhookDeliverySchema,
} from './schemas/webhook-delivery.schema';
import {
  WebhookSubscription,
  WebhookSubscriptionSchema,
} from './schemas/webhook-subscription.schema';

/**
 * Entrega confiável de mensagens e webhooks.
 *
 * Não conhece o domínio de vendas: recebe o que precisa entregar e lê o
 * destinatário do pedido no momento do envio. Quem decide **quando** avisar
 * continua sendo quem processa o evento de negócio.
 */
@Module({
  imports: [
    MongooseModule.forFeature([
      { name: NotificationTemplate.name, schema: NotificationTemplateSchema },
      { name: Notification.name, schema: NotificationSchema },
      { name: DeliveryAttempt.name, schema: DeliveryAttemptSchema },
      { name: WebhookSubscription.name, schema: WebhookSubscriptionSchema },
      { name: WebhookDelivery.name, schema: WebhookDeliverySchema },
      { name: OutboxEvent.name, schema: OutboxEventSchema },
      { name: Order.name, schema: OrderSchema },
    ]),
    MailModule,
  ],
  controllers: [NotificationTemplatesController, DeliveryLogController],
  providers: [
    NotificationTemplatesRepository,
    NotificationTemplatesService,
    NotificationsRepository,
    DeliveryLogRepository,
    NotificationDeliveryService,
    WebhooksRepository,
    WebhookDispatcherService,
    OutboxRepository,
    SecretEncryptionService,
  ],
  exports: [
    NotificationDeliveryService,
    WebhookDispatcherService,
    NotificationTemplatesService,
  ],
})
export class CommunicationsModule {}
