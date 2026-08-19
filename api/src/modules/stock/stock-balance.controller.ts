import { Controller, Get, Param } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Roles } from 'src/common/decorators/roles.decorator';
import { ADMIN_ROLES } from 'src/common/roles';
import { StockBalanceService } from './stock-balance.service';

/**
 * Leitura de diagnóstico da projection de saldo. Fica no módulo de estoque —
 * quem lê o saldo lê o ledger junto — e responde na rota do item de inventário,
 * que é a identidade do domínio.
 */
@ApiTags('inventory-items')
@ApiBearerAuth()
@Roles(...ADMIN_ROLES)
@Controller('inventory-items')
export class StockBalanceController {
  constructor(private readonly balances: StockBalanceService) {}

  @Get(':id/balance')
  @ApiOperation({
    summary: 'Saldo projetado do item e o saldo que o ledger sustenta.',
    description:
      'A divergência é a diferença entre a projection e a soma dos movimentos. ' +
      'Enquanto ela não for zero, a disponibilidade continua vindo de Product.stock.',
  })
  findBalance(@Param('id') id: string) {
    return this.balances.diagnose(id);
  }
}
