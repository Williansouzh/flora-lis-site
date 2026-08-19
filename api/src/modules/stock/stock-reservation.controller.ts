import { Controller, Get, Param, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from 'src/common/decorators/current-user.decorator';
import { Roles } from 'src/common/decorators/roles.decorator';
import { ADMIN_ROLES, type AuthenticatedUser } from 'src/common/roles';
import { StockReservationService } from './stock-reservation.service';

/**
 * Diagnóstico e suporte de reservas. Criar reserva é papel do fluxo de venda,
 * não de um endpoint: aqui a loja só enxerga o que está segurando saldo e
 * libera manualmente o que ficou preso.
 */
@ApiTags('stock')
@ApiBearerAuth()
@Roles(...ADMIN_ROLES)
@Controller('stock/reservations')
export class StockReservationController {
  constructor(private readonly reservations: StockReservationService) {}

  @Get()
  @ApiOperation({ summary: 'Reservas que ainda seguram saldo.' })
  async listHeld() {
    const stockReservations = await this.reservations.listHeld();
    return { stockReservations };
  }

  @Post(':id/release')
  @ApiOperation({
    summary: 'Libera uma reserva presa e devolve o saldo disponível.',
  })
  async release(
    @Param('id') id: string,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    const stockReservation = await this.reservations.releaseById(id, actor);
    return { stockReservation };
  }
}
