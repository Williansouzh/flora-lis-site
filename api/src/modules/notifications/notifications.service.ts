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
 * registrados. É best-effort: uma falha de canal nunca quebra o fluxo de
 * negócio (criar pedido / mudar status).
 */
@Injectable()
export class NotificationsService {
  private readonly logger = new Logger(NotificationsService.name);

  constructor(
    @Inject(NOTIFICATION_CHANNELS)
    private readonly channels: NotificationChannel[],
  ) {}

  orderCreated(order: OrderDocument): void {
    void this.dispatch({
      type: 'order.created',
      title: 'Novo pedido recebido',
      message: `${order.customerName} — ${formatBRL(order.total)} em ${order.items.length} item(ns)`,
      orderId: order.id,
    });
  }

  orderStatusChanged(order: OrderDocument): void {
    void this.dispatch({
      type: 'order.status_changed',
      title: 'Status do pedido atualizado',
      message: `${order.customerName} → ${STATUS_LABELS[order.status] ?? order.status}`,
      orderId: order.id,
    });
  }

  private async dispatch(event: NotificationEvent): Promise<void> {
    await Promise.all(
      this.channels.map((channel) =>
        channel.send(event).catch((err) =>
          this.logger.error(
            `Canal "${channel.name}" falhou ao notificar`,
            err as Error,
          ),
        ),
      ),
    );
  }
}

function formatBRL(cents: number): string {
  return (cents / 100).toLocaleString('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  });
}
