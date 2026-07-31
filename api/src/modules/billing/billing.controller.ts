import { Body, Controller, Get, HttpCode, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from 'src/common/decorators/current-user.decorator';
import { Public } from 'src/common/decorators/public.decorator';
import { Roles } from 'src/common/decorators/roles.decorator';
import type { AuthenticatedUser } from 'src/common/roles';
import { BillingService } from './billing.service';
import { ChangePlanDto } from './dto/change-plan.dto';

interface MpSubscriptionWebhookBody {
  type?: string;
  action?: string;
  data?: { id?: string | number };
}

@ApiTags('billing')
@Controller('billing')
export class BillingController {
  constructor(private readonly billing: BillingService) {}

  /** Tabela pública de planos — landing de vendas do SaaS. */
  @Get('plans')
  @Public()
  @ApiOperation({ summary: 'Planos e limites da plataforma (público).' })
  plans() {
    return this.billing.getPublicPlans();
  }

  @Get('status')
  @Roles('master', 'gerente')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Plano atual da loja e limites.' })
  status() {
    return this.billing.getStatus();
  }

  @Get('history')
  @Roles('master', 'gerente')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Histórico de cobrança da loja.' })
  history() {
    return this.billing.history();
  }

  @Post('upgrade')
  @Roles('master')
  @ApiBearerAuth()
  @HttpCode(200)
  @ApiOperation({ summary: 'Inicia a assinatura do plano Profissional.' })
  upgrade(@CurrentUser() user: AuthenticatedUser, @Body() dto: ChangePlanDto) {
    return this.billing.changePlan(user.email, dto.plan);
  }

  @Post('cancel')
  @Roles('master')
  @ApiBearerAuth()
  @HttpCode(200)
  @ApiOperation({ summary: 'Cancela a assinatura e volta ao plano Grátis.' })
  async cancel() {
    await this.billing.cancelSubscription();
    return { ok: true };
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
