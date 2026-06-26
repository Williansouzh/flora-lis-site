export const NOTIFICATION_CHANNELS = Symbol('NOTIFICATION_CHANNELS');

export type NotificationType = 'order.created' | 'order.status_changed';

export interface NotificationEvent {
  type: NotificationType;
  title: string;
  message: string;
  orderId: string;
}

/**
 * Porta de saída para notificações. Hoje só temos o canal de console (dev),
 * mas adicionar WhatsApp/e-mail é só implementar esta interface e registrá-la
 * no array de canais do módulo — sem tocar no fluxo de pedido.
 */
export interface NotificationChannel {
  readonly name: string;
  send(event: NotificationEvent): Promise<void>;
}
