import { Body, Controller, DefaultValuePipe, Get, Param, ParseIntPipe, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from 'src/common/decorators/current-user.decorator';
import { Roles } from 'src/common/decorators/roles.decorator';
import { ADMIN_ROLES, type AuthenticatedUser } from 'src/common/roles';
import { StockService } from './stock.service';
import { AdjustDto, LossDto, RestockDto } from './dto/stock-ops.dto';

/** Gestão de estoque (somente admin): reposição, ajuste, perda e histórico. */
@ApiTags('stock')
@ApiBearerAuth()
@Roles(...ADMIN_ROLES)
@Controller('stock')
export class StockController {
  constructor(private readonly service: StockService) {}

  @Get('low')
  @ApiOperation({ summary: 'Produtos com estoque baixo (<= limite).' })
  async low() {
    const products = await this.service.lowStock()
    return { products }
  }

  @Get('low/count')
  @ApiOperation({ summary: 'Quantidade de produtos com estoque baixo.' })
  async lowCount() {
    const count = await this.service.countLowStock()
    return { count }
  }

  @Get('expiring')
  @ApiOperation({ summary: 'Lotes que vencem nos próximos N dias (padrão 7).' })
  async expiring(
    @Query('days', new DefaultValuePipe(7), ParseIntPipe) days: number,
  ) {
    const lots = await this.service.expiringLots(days)
    return { lots }
  }

  @Get(':productId/movements')
  @ApiOperation({ summary: 'Histórico de movimentações de um produto.' })
  async movements(@Param('productId') productId: string) {
    const movements = await this.service.listByProduct(productId)
    return { movements }
  }

  @Get(':productId/lots')
  @ApiOperation({ summary: 'Lotes de um produto (perecibilidade).' })
  async lots(@Param('productId') productId: string) {
    const lots = await this.service.listLots(productId)
    return { lots }
  }

  @Post(':productId/restock')
  @ApiOperation({ summary: 'Entrada de estoque (reposição + lote).' })
  async restock(
    @Param('productId') productId: string,
    @Body() dto: RestockDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.service.restock(productId, dto.quantity, dto.note, user.name, {
      expiresAt: dto.expiresAt,
      cost: dto.cost,
    })
  }

  @Post(':productId/adjust')
  @ApiOperation({ summary: 'Ajuste manual de estoque (±).' })
  async adjust(
    @Param('productId') productId: string,
    @Body() dto: AdjustDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.service.adjust(productId, dto.delta, dto.note, user.name)
  }

  @Post(':productId/loss')
  @ApiOperation({ summary: 'Registrar perda/descarte de estoque.' })
  async loss(
    @Param('productId') productId: string,
    @Body() dto: LossDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.service.registerLoss(productId, dto.quantity, dto.note, user.name)
  }
}
