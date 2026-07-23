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
import { runWithTenant, tenantStoreOf } from 'src/common/tenant-context';
import { TenantsService } from '../tenants/tenants.service';
import { PaymentWebhookService } from './payment-webhook.service';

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
    private readonly tenants: TenantsService,
    private readonly webhooks: PaymentWebhookService,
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
    // Limita cardinalidade/tamanho da inbox e impede injeção de path/log.
    // IDs atuais do MP são numéricos; o alfabeto conservador mantém
    // compatibilidade com identificadores antigos e ambientes de teste.
    if (!/^[A-Za-z0-9_-]{1,64}$/.test(paymentId)) return { ok: true };

    const tenant = tenantSlug
      ? await this.tenants.findBySlug(tenantSlug)
      : await this.tenants.resolveByHost('');
    if (!tenant) {
      this.logger.warn(`Webhook MP para loja desconhecida: "${tenantSlug ?? ''}".`);
      return { ok: true };
    }

    await runWithTenant(tenantStoreOf(tenant), () =>
      this.webhooks.receive(paymentId),
    );

    return { ok: true };
  }
}
