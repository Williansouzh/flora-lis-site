import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { MailService } from '../../mail/mail.service';
import type { NotificationChannel, NotificationEvent } from '../notification.types';

@Injectable()
export class EmailNotificationChannel implements NotificationChannel {
  readonly name = 'email';
  private readonly adminEmail: string;
  private readonly frontendUrl: string;

  constructor(
    private readonly mail: MailService,
    private readonly config: ConfigService,
  ) {
    this.adminEmail = this.config.get<string>('seedAdminEmail') ?? 'admin@floraelis.com.br';
    this.frontendUrl = this.config.get<string>('frontendUrl') ?? 'http://localhost:3000';
  }

  async send(event: NotificationEvent): Promise<void> {
    // order.created / order.status_changed chegam com orderId e dados básicos.
    // A notification não carrega o documento completo, mas carrega o suficiente
    // para o admin. Os emails do CLIENTE (confirmação e mudança de status) são
    // enviados pelo OutboxWorkerService, que tem o documento completo.
    if (event.type === 'order.created') {
      // Email para o admin sobre novo pedido.
      await this.mail.sendStockAlert(this.adminEmail, []).catch(() => null);
    }
  }
}
