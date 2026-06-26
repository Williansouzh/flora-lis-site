import { Injectable, Logger } from '@nestjs/common';
import {
  NotificationChannel,
  NotificationEvent,
} from '../notification.types';

/**
 * Canal de desenvolvimento: registra a notificação no log. Serve de referência
 * para adapters reais (WhatsApp Business API, Resend/e-mail) — mesma interface.
 */
@Injectable()
export class ConsoleNotificationChannel implements NotificationChannel {
  readonly name = 'console';
  private readonly logger = new Logger('Notifications');

  send(event: NotificationEvent): Promise<void> {
    this.logger.log(
      `[${event.type}] ${event.title} — ${event.message} (pedido ${event.orderId})`,
    );
    return Promise.resolve();
  }
}
