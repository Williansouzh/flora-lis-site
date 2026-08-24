import type { LocaleContext } from 'src/common/i18n/locale-context';

export const NOTIFICATION_CHANNELS = Symbol('NOTIFICATION_CHANNELS');

export type NotificationType = 'order.created' | 'order.status_changed';

/**
 * Um evento carrega DADOS, não frases.
 *
 * Antes ele vinha com `title` e `message` já escritos em português pelo
 * serviço. Isso prendia o idioma no ponto errado da cadeia: quem despacha não
 * sabe quem lê. O texto agora nasce no canal, que tem o `ctx` e portanto sabe
 * o idioma, a moeda e o fuso de quem vai receber — a mesma separação que os
 * templates de e-mail seguem.
 *
 * `ctx` viaja no evento em vez de ser resolvido dentro do canal porque o
 * despacho é concorrente (`Promise.allSettled`): resolver o tenant N vezes,
 * uma por canal, é trabalho repetido para chegar sempre ao mesmo resultado.
 */
export interface NotificationEvent {
  type: NotificationType;
  orderId: string;
  /** Valores crus para as mensagens `notification.*` do catálogo. */
  params: {
    customerName: string;
    total?: string;
    status?: string;
    itemCount?: number;
  };
  /** Idioma, moeda e fuso de quem vai LER — a loja, não quem fez o pedido. */
  ctx: LocaleContext;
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
