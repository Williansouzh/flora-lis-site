import {
  Body,
  Controller,
  HttpCode,
  Logger,
  Post,
  Query,
} from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Public } from 'src/common/decorators/public.decorator';
import { runWithTenant } from 'src/common/tenant-context';
import { SettingsService } from '../settings/settings.service';
import { OrdersService } from '../orders/orders.service';
import { TenantsService } from '../tenants/tenants.service';
import { MercadoPagoService } from './mercadopago.service';

interface MpWebhookBody {
  type?: string;
  action?: string;
  data?: { id?: string | number };
}

/**
 * Recebe notificações de pagamento do Mercado Pago.
 * O MP faz POST a esta URL ao detectar mudança de status num pagamento.
 *
 * Multi-tenant: a `notification_url` enviada na criação do pagamento carrega
 * `?tenant={slug}` — o webhook processa dentro do contexto dessa loja (o token
 * MP e o pedido são tenant-escopados). Sem o parâmetro, cai na loja padrão
 * (compatibilidade com webhooks configurados na conta antes do SaaS).
 */
@ApiTags('payments')
@Controller('payments')
export class PaymentsController {
  private readonly logger = new Logger(PaymentsController.name);

  constructor(
    private readonly settings: SettingsService,
    private readonly orders: OrdersService,
    private readonly tenants: TenantsService,
    private readonly mp: MercadoPagoService,
  ) {}

  @Post('webhook')
  @Public()
  @HttpCode(200)
  @ApiOperation({ summary: 'Webhook de pagamentos (Mercado Pago).' })
  async handleWebhook(
    @Body() body: MpWebhookBody,
    @Query('tenant') tenantSlug?: string,
  ) {
    if (body?.type !== 'payment' && body?.action !== 'payment.updated') {
      return { ok: true };
    }

    const paymentId = String(body?.data?.id ?? '');
    if (!paymentId) return { ok: true };

    const tenant = tenantSlug
      ? await this.tenants.findBySlug(tenantSlug)
      : await this.tenants.resolveByHost('');
    if (!tenant) {
      this.logger.warn(`Webhook MP para loja desconhecida: "${tenantSlug ?? ''}".`);
      return { ok: true };
    }

    await runWithTenant(
      {
        tenantId: tenant.id as string,
        slug: tenant.slug,
        name: tenant.name,
        plan: tenant.plan,
      },
      () => this.processPayment(paymentId),
    );

    return { ok: true };
  }

  private async processPayment(paymentId: string): Promise<void> {
    const token = await this.settings.getMercadoPagoAccessToken();
    if (!token) return;

    try {
      const info = await this.mp.getPaymentInfo(token, paymentId);
      if (!info.orderId) return;

      if (info.status === 'approved') {
        await this.orders.updateStatusByGatewayReference(info.orderId, 'confirmado', paymentId);
        this.logger.log(`Pedido ${info.orderId} confirmado via webhook MP (payment ${paymentId}).`);
      } else if (info.status === 'rejected' || info.status === 'cancelled') {
        await this.orders.updateStatusByGatewayReference(info.orderId, 'cancelado', paymentId);
        this.logger.warn(`Pedido ${info.orderId} cancelado via webhook MP (status: ${info.status}).`);
      }
    } catch (err) {
      this.logger.error(`Webhook MP: erro ao processar payment ${paymentId}`, err);
    }
  }
}
