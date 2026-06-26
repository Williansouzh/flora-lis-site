import { Module } from '@nestjs/common';
import { NotificationsService } from './notifications.service';
import { ConsoleNotificationChannel } from './channels/console.channel';
import {
  NOTIFICATION_CHANNELS,
  NotificationChannel,
} from './notification.types';

/**
 * Canais de notificação registrados. Para habilitar WhatsApp/e-mail, adicione
 * o adapter aqui — o restante do app só conhece o NotificationsService.
 */
@Module({
  providers: [
    ConsoleNotificationChannel,
    {
      provide: NOTIFICATION_CHANNELS,
      useFactory: (consoleChannel: ConsoleNotificationChannel): NotificationChannel[] => [
        consoleChannel,
      ],
      inject: [ConsoleNotificationChannel],
    },
    NotificationsService,
  ],
  exports: [NotificationsService],
})
export class NotificationsModule {}
