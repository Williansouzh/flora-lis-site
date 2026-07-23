import { Inject, Injectable, Logger } from '@nestjs/common';
import { OrderDocument } from '../orders/schemas/order.schema';
import {
  NOTIFICATION_CHANNELS,
  NotificationChannel,
  NotificationEvent,
} from './notification.types';

const STATUS_LABELS: Record<string, string> = {
  pendente: 'Pendente',
  confirmado: 'Confirmado',
  em_preparo: 'Em preparo',
  em_entrega: 'Em entrega',
  entregue: 'Entregue',
  cancelado: 'Cancelado',
};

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
    return this.dispatch({
      type: 'order.created',
      title: 'Novo pedido recebido',
      message: `${order.customerName} — ${formatBRL(order.total)} em ${order.items.length} item(ns)`,
      orderId: order.id,
    });
  }

  orderStatusChanged(
    order: OrderDocument,
    status = order.status,
  ): Promise<void> {
    return this.dispatch({
      type: 'order.status_changed',
      title: 'Status do pedido atualizado',
      message: `${order.customerName} → ${STATUS_LABELS[status] ?? status}`,
      orderId: order.id,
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

function formatBRL(cents: number): string {
  return (cents / 100).toLocaleString('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  });
}
