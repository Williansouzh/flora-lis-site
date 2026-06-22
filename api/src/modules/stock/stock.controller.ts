import { Body, Controller, Get, Param, Post } from '@nestjs/common';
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

  @Get(':productId/movements')
  @ApiOperation({ summary: 'Histórico de movimentações de um produto.' })
  async movements(@Param('productId') productId: string) {
    const movements = await this.service.listByProduct(productId)
    return { movements }
  }

  @Post(':productId/restock')
  @ApiOperation({ summary: 'Entrada de estoque (reposição).' })
  async restock(
    @Param('productId') productId: string,
    @Body() dto: RestockDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.service.restock(productId, dto.quantity, dto.note, user.name)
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
