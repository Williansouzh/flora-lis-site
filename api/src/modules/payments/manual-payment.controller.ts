import { Body, Controller, HttpCode, Ip, Param, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from 'src/common/decorators/current-user.decorator';
import { Roles } from 'src/common/decorators/roles.decorator';
import { ADMIN_ROLES, type AuthenticatedUser } from 'src/common/roles';
import { OrderStatusService } from '../orders/order-status.service';
import { ConfirmManualPaymentDto } from './dto/manual-payment.dto';
import { PaymentLedgerService } from './payment-ledger.service';

/**
 * Confirmação humana de recebimento (D-010). Fica separada do controller de
 * leitura porque depende do ciclo de vida do pedido — mesma razão pela qual o
 * webhook mora no OrdersModule.
 *
 * O comando é a ÚNICA forma de um PIX da própria loja virar pago: gerar o BR
 * Code não confirma nada, e o provedor continua sendo o caminho preferido
 * quando a loja usa gateway.
 */
@ApiTags('payments')
@ApiBearerAuth()
@Roles(...ADMIN_ROLES)
@Controller('payments')
export class ManualPaymentController {
  constructor(
    private readonly ledger: PaymentLedgerService,
    private readonly orderStatus: OrderStatusService,
  ) {}

  @Post('intents/:id/confirm-manual')
  @HttpCode(200)
  @ApiOperation({
    summary: 'Confirma manualmente o recebimento de um Pix da loja.',
    description:
      'Exige valor igual ao total do pedido e evidência do recebimento. ' +
      'Um pedido confirmado por aqui não tem cobrança no gateway: a devolução, ' +
      'se necessária, é registrada manualmente pela loja.',
  })
  async confirmManual(
    @Param('id') id: string,
    @Body() dto: ConfirmManualPaymentDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Ip() ip: string,
  ) {
    const { paymentIntent } = await this.ledger.readIntent(id);
    await this.orderStatus.confirmPixPaymentManually(
      paymentIntent.orderId,
      {
        amount: dto.amount,
        externalId: dto.externalId ?? null,
        evidence: {
          type: dto.evidence.type,
          reference: dto.evidence.reference ?? '',
          note: dto.evidence.note ?? '',
        },
        receivedAt: dto.receivedAt ? new Date(dto.receivedAt) : null,
        idempotencyKey: dto.idempotencyKey,
      },
      actor,
      ip,
    );
    return this.ledger.readIntent(id);
  }
}
