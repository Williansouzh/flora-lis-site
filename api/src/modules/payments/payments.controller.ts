import { Body, Controller, HttpCode, Logger, Post } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Public } from 'src/common/decorators/public.decorator';
import { SettingsService } from '../settings/settings.service';
import { OrdersService } from '../orders/orders.service';
import { MercadoPagoService } from './mercadopago.service';

interface MpWebhookBody {
  type?: string;
  action?: string;
  data?: { id?: string | number };
}

/**
 * Recebe notificações de pagamento do Mercado Pago.
 * O MP faz POST a esta URL ao detectar mudança de status num pagamento.
 */
@ApiTags('payments')
@Controller('payments')
export class PaymentsController {
  private readonly logger = new Logger(PaymentsController.name);

  constructor(
    private readonly settings: SettingsService,
    private readonly orders: OrdersService,
    private readonly mp: MercadoPagoService,
  ) {}

  @Post('webhook')
  @Public()
  @HttpCode(200)
  @ApiOperation({ summary: 'Webhook de pagamentos (Mercado Pago).' })
  async handleWebhook(@Body() body: MpWebhookBody) {
    if (body?.type !== 'payment' && body?.action !== 'payment.updated') {
      return { ok: true };
    }

    const paymentId = String(body?.data?.id ?? '');
    if (!paymentId) return { ok: true };

    const token = await this.settings.getMercadoPagoAccessToken();
    if (!token) return { ok: true };

    try {
      const info = await this.mp.getPaymentInfo(token, paymentId);
      if (!info.orderId) return { ok: true };

      if (info.status === 'approved') {
        await this.orders.updateStatusByGatewayId(info.orderId, 'confirmado', paymentId);
        this.logger.log(`Pedido ${info.orderId} confirmado via webhook MP (payment ${paymentId}).`);
      } else if (info.status === 'rejected' || info.status === 'cancelled') {
        await this.orders.updateStatusByGatewayId(info.orderId, 'cancelado', paymentId);
        this.logger.warn(`Pedido ${info.orderId} cancelado via webhook MP (status: ${info.status}).`);
      }
    } catch (err) {
      this.logger.error(`Webhook MP: erro ao processar payment ${paymentId}`, err);
    }

    return { ok: true };
  }
}
