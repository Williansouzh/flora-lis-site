import {
  Body,
  Controller,
  Get,
  HttpCode,
  Ip,
  Param,
  Patch,
  Post,
  Query,
  Res,
  StreamableFile,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import type { Response } from 'express';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { CurrentUser } from 'src/common/decorators/current-user.decorator';
import { PaginationQueryDto } from 'src/common/dto/pagination-query.dto';
import { Public } from 'src/common/decorators/public.decorator';
import { RequireCapability } from 'src/common/decorators/require-capability.decorator';
import { Roles } from 'src/common/decorators/roles.decorator';
import { PlanFeature } from 'src/common/decorators/plan-feature.decorator';
import { OptionalJwtAuthGuard } from 'src/common/guards/optional-jwt-auth.guard';
import { ADMIN_ROLES, POS_ROLES, type AuthenticatedUser } from 'src/common/roles';
import { CheckoutService } from './checkout.service';
import { OrderQueryService } from './order-query.service';
import { OrderStatusService } from './order-status.service';
import { OrderResolutionService } from './order-resolution.service';
import { PosSaleService } from './pos-sale.service';
import { CreateOrderDto } from './dto/create-order.dto';
import { CreatePosSaleDto } from './dto/create-pos-sale.dto';
import { UpdateOrderStatusDto } from './dto/update-order-status.dto';
import { PartialRefundDto, SubstitutionDto } from './dto/resolve-order.dto';
import { QueryOrdersDto } from './dto/query-orders.dto';
import { currentTenantId } from 'src/common/tenant-context';

const CHECKOUT_RATE_LIMIT = process.env.NODE_ENV === 'test' ? 1_000 : 30;

@ApiTags('orders')
@Controller('orders')
export class OrdersController {
  constructor(
    private readonly checkout: CheckoutService,
    private readonly queries: OrderQueryService,
    private readonly status: OrderStatusService,
    private readonly resolutions: OrderResolutionService,
    private readonly pos: PosSaleService,
    private readonly jwt: JwtService,
  ) {}

  @Get(':id/realtime-ticket')
  @Public()
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  async realtimeTicket(@Param('id') id: string, @Query('token') token?: string) {
    const tenantId = currentTenantId();
    if (!token || !tenantId) throw new UnauthorizedException('Token do pedido ausente.');
    await this.queries.findPublic(id, token);
    return {
      ticket: await this.jwt.signAsync(
        { purpose: 'order-realtime', orderId: id, tenantId },
        { expiresIn: '5m' },
      ),
    };
  }

  /**
   * Checkout. Login é OPCIONAL: com token de cliente, o pedido fica vinculado
   * à conta; sem token, é criado como convidado.
   */
  @Post()
  @Public()
  @UseGuards(OptionalJwtAuthGuard)
  // Checkout recebe tráfego de compradores atrás do mesmo NAT (lojas,
  // escritórios, operadoras móveis). O limite global continua valendo e este
  // teto evita bloquear uma campanha legítima sem abrir a rota sem controle.
  @Throttle({ default: { limit: CHECKOUT_RATE_LIMIT, ttl: 60_000 } })
  @HttpCode(201)
  @ApiOperation({ summary: 'Cria um pedido (checkout; login opcional).' })
  async create(
    @Body() dto: CreateOrderDto,
    @CurrentUser() user?: AuthenticatedUser,
  ) {
    const customerId = user?.role === 'customer' ? user.sub : undefined;
    const order = await this.checkout.create(dto, customerId);
    return { order };
  }

  /** Venda no balcão (PDV não fiscal): pedido já pago, com baixa de estoque. */
  @Post('pos')
  @PlanFeature('allowPdv')
  @Roles(...POS_ROLES)
  @HttpCode(201)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Registra uma venda no balcão (PDV, admin).' })
  async createPosSale(
    @Body() dto: CreatePosSaleDto,
    @CurrentUser() user: AuthenticatedUser,
    @Ip() ip: string,
  ) {
    const order = await this.pos.create(dto, user, ip);
    return { order };
  }

  @Get()
  @Roles(...ADMIN_ROLES)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Lista pedidos paginados (admin; máximo 100 por página).',
  })
  async findAll(@Query() query: QueryOrdersDto) {
    return this.queries.findAllPaginated(query);
  }

  @Get('me')
  @Roles('customer')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Pedidos do cliente autenticado.' })
  async findMine(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: PaginationQueryDto,
  ) {
    return this.queries.findByCustomerPaginated(
      user.sub,
      query.page ?? 1,
      query.limit ?? 20,
    );
  }

  @Get('export/csv')
  @Roles(...ADMIN_ROLES)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Exporta pedidos em CSV por streaming, com memória limitada (admin).',
  })
  exportCsv(
    @Res({ passthrough: true }) res: Response,
  ): StreamableFile {
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="pedidos-${new Date().toISOString().slice(0, 10)}.csv"`,
    );
    return new StreamableFile(this.queries.exportCsvStream());
  }

  /**
   * Leitura de um pedido. Três caminhos: por `?token=` (página de sucesso
   * pública), pelo dono (cliente logado) ou por admin.
   */
  @Get(':id')
  @Public()
  @UseGuards(OptionalJwtAuthGuard)
  @ApiOperation({ summary: 'Busca um pedido (token público, dono ou admin).' })
  async findOne(
    @Param('id') id: string,
    @Query('token') token?: string,
    @CurrentUser() user?: AuthenticatedUser,
  ) {
    if (token) {
      return { order: await this.queries.findPublic(id, token) };
    }
    if (user && POS_ROLES.includes(user.role)) {
      // `caixa` também lê (para imprimir o recibo da venda de balcão).
      return { order: await this.queries.findByIdForAdmin(id) };
    }
    if (user?.role === 'customer') {
      return { order: await this.queries.findOwned(id, user.sub) };
    }
    throw new UnauthorizedException('Informe o token do pedido ou autentique-se.');
  }

  @Patch(':id/status')
  @Roles(...ADMIN_ROLES)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Atualiza o status de um pedido (admin).' })
  async updateStatus(
    @Param('id') id: string,
    @Body() dto: UpdateOrderStatusDto,
    @CurrentUser() user: AuthenticatedUser,
    @Ip() ip: string,
  ) {
    const order = await this.status.updateStatus(id, dto.status, user, ip, {
      expectedState: dto.expectedState,
      idempotencyKey: dto.idempotencyKey,
      reason: dto.reason,
      correlationId: dto.correlationId,
    });
    return { order };
  }

  /** Devolução: reembolso parcial (gateway ou manual) + retorno ao estoque. */
  @Post(':id/resolutions/refund')
  @RequireCapability('orders.refund')
  @Roles(...ADMIN_ROLES)
  @HttpCode(200)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Registra uma devolução com reembolso parcial (admin).' })
  async refund(
    @Param('id') id: string,
    @Body() dto: PartialRefundDto,
    @CurrentUser() user: AuthenticatedUser,
    @Ip() ip: string,
  ) {
    const order = await this.resolutions.refund(id, dto, user, ip);
    return { order };
  }

  /** Substituição de item (baixa o substituto; opcionalmente devolve o original). */
  @Post(':id/resolutions/substitution')
  @Roles(...ADMIN_ROLES)
  @HttpCode(200)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Registra a substituição de um item do pedido (admin).' })
  async substitute(
    @Param('id') id: string,
    @Body() dto: SubstitutionDto,
    @CurrentUser() user: AuthenticatedUser,
    @Ip() ip: string,
  ) {
    const order = await this.resolutions.substitute(id, dto, user, ip);
    return { order };
  }
}
