import { Controller, Get, Param, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Roles } from 'src/common/decorators/roles.decorator';
import { ADMIN_ROLES } from 'src/common/roles';
import { PaymentLedgerQueryDto } from './dto/payment-ledger.dto';
import { PaymentLedgerService } from './payment-ledger.service';

/**
 * Leitura do ledger financeiro. Somente leitura: os fatos nascem no checkout,
 * no webhook do gateway e nas sagas de reembolso, nunca em um endpoint.
 */
@ApiTags('payments')
@ApiBearerAuth()
@Roles(...ADMIN_ROLES)
@Controller('payments')
export class PaymentLedgerController {
  constructor(private readonly ledger: PaymentLedgerService) {}

  @Get('intents')
  @ApiOperation({ summary: 'Extrato financeiro de um pedido.' })
  findByOrder(@Query() query: PaymentLedgerQueryDto) {
    return this.ledger.readIntentByOrder(query.orderId);
  }

  @Get('intents/:id')
  @ApiOperation({ summary: 'Intenção de pagamento, transações e devoluções.' })
  findOne(@Param('id') id: string) {
    return this.ledger.readIntent(id);
  }
}
