import { Inject, Injectable, Logger } from '@nestjs/common';
import { formatMoney, readerContext } from 'src/common/i18n/locale-context';
import { OrderDocument } from '../orders/schemas/order.schema';
import {
  NOTIFICATION_CHANNELS,
  NotificationChannel,
  NotificationEvent,
} from './notification.types';

/**
 * Orquestra o envio de notificações de pedido para todos os canais
 * registrados. Erros são propagados ao worker da outbox, que persiste o
 * backoff e tenta novamente sem afetar o fluxo de negócio original.
 */
@Injectable()
export class NotificationsService {
  private readonly logger = new Logger(NotificationsService.name);

  constructor(
    @Inject(NOTIFICATION_CHANNELS)
    private readonly channels: NotificationChannel[],
  ) {}

  orderCreated(order: OrderDocument): Promise<void> {
    const ctx = readerContext();
    return this.dispatch({
      type: 'order.created',
      orderId: order.id,
      ctx,
      params: {
        customerName: order.customerName,
        // Já formatado: a moeda é da LOJA, e o canal não a conhece.
        total: formatMoney(order.total, ctx),
        itemCount: order.items.length,
      },
    });
  }

  orderStatusChanged(
    order: OrderDocument,
    status = order.status,
  ): Promise<void> {
    const ctx = readerContext();
    return this.dispatch({
      type: 'order.status_changed',
      orderId: order.id,
      ctx,
      params: {
        customerName: order.customerName,
        // Cai no valor cru se o status for novo e ainda não tiver rótulo.
        status: ctx.t(`orderStatusLabel.${status}`),
      },
    });
  }

  private async dispatch(event: NotificationEvent): Promise<void> {
    const results = await Promise.allSettled(
      this.channels.map((channel) => channel.send(event)),
    );
    const failures = results.flatMap((result, index) => {
      if (result.status === 'fulfilled') return [];
      this.logger.error(
        `Canal "${this.channels[index].name}" falhou ao notificar`,
        result.reason as Error,
      );
      return [result.reason];
    });
    if (failures.length > 0) {
      throw new Error(`${failures.length} canal(is) de notificação falharam.`);
    }
  }
}
