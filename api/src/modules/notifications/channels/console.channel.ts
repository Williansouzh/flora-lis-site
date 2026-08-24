import { Injectable, Logger } from '@nestjs/common';
import { NotificationChannel, NotificationEvent } from '../notification.types';

const MESSAGE_KEY: Record<string, string> = {
  'order.created': 'notification.orderCreated',
  'order.status_changed': 'notification.orderStatusChanged',
};

/**
 * Canal de desenvolvimento: registra a notificação no log. Serve de referência
 * para adapters reais (WhatsApp Business API, Resend/e-mail) — mesma interface,
 * e o mesmo par `title`/`message` montado a partir do catálogo.
 */
@Injectable()
export class ConsoleNotificationChannel implements NotificationChannel {
  readonly name = 'console';
  private readonly logger = new Logger('Notifications');

  send(event: NotificationEvent): Promise<void> {
    const base = MESSAGE_KEY[event.type] ?? event.type;
    const title = event.ctx.t(`${base}.title`);
    const message = event.ctx.t(`${base}.message`, event.params);
    this.logger.log(
      `[${event.type}] ${title} — ${message} (pedido ${event.orderId})`,
    );
    return Promise.resolve();
  }
}
