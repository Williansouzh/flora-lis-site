import { Controller, Get, HttpCode, Param, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from 'src/common/decorators/current-user.decorator';
import { RequireCapability } from 'src/common/decorators/require-capability.decorator';
import { Roles } from 'src/common/decorators/roles.decorator';
import { ADMIN_ROLES, type AuthenticatedUser } from 'src/common/roles';
import { StockReconciliationService } from './stock-reconciliation.service';

/**
 * Conferência de estoque: pede, acompanha e lê as diferenças. Não existe rota
 * de correção — reparo de saldo é decisão de negócio, não efeito de endpoint.
 */
@ApiTags('stock')
@ApiBearerAuth()
@Roles(...ADMIN_ROLES)
@Controller('stock/reconciliation-runs')
export class StockReconciliationController {
  constructor(private readonly reconciliation: StockReconciliationService) {}

  @Post()
  @RequireCapability('inventory.reconcile')
  @HttpCode(202)
  @ApiOperation({
    summary: 'Pede uma conferência de estoque.',
    description:
      'A varredura roda em segundo plano, em lotes. Uma conferência já aberta ' +
      'atende o pedido em vez de enfileirar outra igual.',
  })
  async request(@CurrentUser() actor: AuthenticatedUser) {
    const stockReconciliationRun = await this.reconciliation.request(actor);
    return { stockReconciliationRun };
  }

  @Get()
  @ApiOperation({ summary: 'Últimas conferências da loja.' })
  async list() {
    const stockReconciliationRuns = await this.reconciliation.listRuns();
    return { stockReconciliationRuns };
  }

  @Get(':id')
  @ApiOperation({ summary: 'Resultado de uma conferência e suas diferenças.' })
  findOne(@Param('id') id: string) {
    return this.reconciliation.report(id);
  }
}
