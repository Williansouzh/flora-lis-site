import { Body, Controller, Get, HttpCode, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from 'src/common/decorators/current-user.decorator';
import { Public } from 'src/common/decorators/public.decorator';
import { Roles } from 'src/common/decorators/roles.decorator';
import type { AuthenticatedUser } from 'src/common/roles';
import { BillingService } from './billing.service';

interface MpSubscriptionWebhookBody {
  type?: string;
  action?: string;
  data?: { id?: string | number };
}

@ApiTags('billing')
@Controller('billing')
export class BillingController {
  constructor(private readonly billing: BillingService) {}

  @Get('status')
  @Roles('master', 'gerente')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Plano atual da loja e limites.' })
  status() {
    return this.billing.getStatus();
  }

  @Post('upgrade')
  @Roles('master')
  @ApiBearerAuth()
  @HttpCode(200)
  @ApiOperation({ summary: 'Inicia a assinatura do plano Profissional.' })
  upgrade(@CurrentUser() user: AuthenticatedUser) {
    return this.billing.createUpgrade(user.email);
  }

  /** Webhook de assinaturas do MP da plataforma (preapproval). */
  @Post('webhook')
  @Public()
  @HttpCode(200)
  @ApiOperation({ summary: 'Webhook de assinaturas (Mercado Pago preapproval).' })
  async webhook(@Body() body: MpSubscriptionWebhookBody) {
    const isPreapproval =
      body?.type === 'subscription_preapproval' ||
      (body?.action ?? '').startsWith('subscription_preapproval');
    const preapprovalId = String(body?.data?.id ?? '');
    if (isPreapproval && preapprovalId) {
      await this.billing.handlePreapprovalNotification(preapprovalId);
    }
    return { ok: true };
  }
}
