import { Body, Controller, Get, HttpCode, Put, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from 'src/common/decorators/current-user.decorator';
import { RequireCapability } from 'src/common/decorators/require-capability.decorator';
import { Roles } from 'src/common/decorators/roles.decorator';
import { ADMIN_ROLES, type AuthenticatedUser } from 'src/common/roles';
import { InventorySourceService } from './inventory-source.service';
import { SwitchInventorySourceDto } from './dto/inventory-source.dto';

/**
 * Cutover da fonte de verdade do estoque (D-011, D-012). A troca é por loja e
 * reversível: voltar para `product` nunca é bloqueado.
 */
@ApiTags('stock')
@ApiBearerAuth()
@Roles(...ADMIN_ROLES)
@RequireCapability('inventory.manage')
@Controller('inventory-source')
export class InventorySourceController {
  constructor(private readonly inventorySource: InventorySourceService) {}

  @Get()
  @ApiOperation({
    summary: 'Fonte de verdade atual e as pré-condições do cutover.',
    description:
      'As pendências vêm da última conferência de estoque: enquanto houver ' +
      'divergência com o campo legado ou produto sem saldo projetado, a ' +
      'troca é recusada.',
  })
  readiness() {
    return this.inventorySource.readiness();
  }

  @Get('availability')
  @ApiOperation({ summary: 'Disponibilidade dos produtos na fonte vigente.' })
  async availability(@Query('productIds') productIds?: string) {
    const ids = (productIds ?? '')
      .split(',')
      .map((id) => id.trim())
      .filter(Boolean)
      .slice(0, 50);
    const availability = await this.inventorySource.availability(ids);
    return { availability };
  }

  @Put()
  @HttpCode(200)
  @ApiOperation({
    summary: 'Troca a fonte de verdade da loja (kill switch do cutover).',
  })
  switch(
    @Body() dto: SwitchInventorySourceDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.inventorySource.switchTo(dto.source, actor);
  }
}
