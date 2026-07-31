import {
  Body,
  Controller,
  DefaultValuePipe,
  Get,
  HttpCode,
  Ip,
  ParseIntPipe,
  Post,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from 'src/common/decorators/current-user.decorator';
import { Roles } from 'src/common/decorators/roles.decorator';
import { POS_ROLES, type AuthenticatedUser } from 'src/common/roles';
import { CashSessionsService, type CashSessionView } from './cash-sessions.service';
import { CashSessionDocument } from './schemas/cash-session.schema';
import {
  CashMovementDto,
  CloseCashSessionDto,
  OpenCashSessionDto,
} from './dto/cash-session.dto';
import { PlanFeature } from 'src/common/decorators/plan-feature.decorator';

@ApiTags('cash-sessions')
@ApiBearerAuth()
@Roles(...POS_ROLES)
@PlanFeature('allowPdv')
@Controller('cash-sessions')
export class CashSessionsController {
  constructor(private readonly service: CashSessionsService) {}

  /** Sessão aberta do operador (ou null), com esperado e vendas em dinheiro. */
  @Get('current')
  @ApiOperation({ summary: 'Caixa aberto do operador atual.' })
  async current(@CurrentUser() user: AuthenticatedUser) {
    const view = await this.service.currentFor(user.sub);
    return view ? this.present(view) : { session: null };
  }

  @Post('open')
  @HttpCode(201)
  @ApiOperation({ summary: 'Abre o caixa com um fundo de troco.' })
  async open(
    @Body() dto: OpenCashSessionDto,
    @CurrentUser() user: AuthenticatedUser,
    @Ip() ip: string,
  ) {
    return this.present(await this.service.open(user, dto, ip));
  }

  @Post('movement')
  @HttpCode(200)
  @ApiOperation({ summary: 'Registra sangria ou suprimento no caixa aberto.' })
  async movement(
    @Body() dto: CashMovementDto,
    @CurrentUser() user: AuthenticatedUser,
    @Ip() ip: string,
  ) {
    return this.present(await this.service.addMovement(user, dto, ip));
  }

  @Post('close')
  @HttpCode(200)
  @ApiOperation({ summary: 'Fecha o caixa com a conferência da gaveta.' })
  async close(
    @Body() dto: CloseCashSessionDto,
    @CurrentUser() user: AuthenticatedUser,
    @Ip() ip: string,
  ) {
    return this.present(await this.service.close(user, dto, ip));
  }

  @Get()
  @ApiOperation({ summary: 'Sessões de caixa fechadas (relatório).' })
  async listClosed(
    @Query('page', new DefaultValuePipe(1), ParseIntPipe) page: number,
    @Query('limit', new DefaultValuePipe(20), ParseIntPipe) limit: number,
  ) {
    const { items, total } = await this.service.listClosed(page, limit);
    return { items: items.map((s) => this.presentSession(s)), total };
  }

  private present(view: CashSessionView) {
    return {
      ...this.presentSession(view.session),
      cashSales: view.cashSales,
      expectedCash: view.expectedCash,
    };
  }

  private presentSession(s: CashSessionDocument) {
    return {
      id: s.id as string,
      operatorId: s.operatorId,
      operatorName: s.operatorName,
      openingFloat: s.openingFloat,
      movements: s.movements.map((m) => ({
        type: m.type,
        amount: m.amount,
        reason: m.reason,
        at: m.at,
        by: m.by,
      })),
      status: s.status,
      openedAt: s.openedAt,
      closedAt: s.closedAt,
      countedCash: s.countedCash,
      expectedCash: s.expectedCash,
      difference: s.difference,
    };
  }
}
