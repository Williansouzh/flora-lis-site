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
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';
import type { Response } from 'express';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { CurrentUser } from 'src/common/decorators/current-user.decorator';
import { Public } from 'src/common/decorators/public.decorator';
import { Roles } from 'src/common/decorators/roles.decorator';
import { OptionalJwtAuthGuard } from 'src/common/guards/optional-jwt-auth.guard';
import { ADMIN_ROLES, type AuthenticatedUser } from 'src/common/roles';
import { OrdersService } from './orders.service';
import { CreateOrderDto } from './dto/create-order.dto';
import { UpdateOrderStatusDto } from './dto/update-order-status.dto';
import { QueryOrdersDto } from './dto/query-orders.dto';

@ApiTags('orders')
@Controller('orders')
export class OrdersController {
  constructor(private readonly service: OrdersService) {}

  /**
   * Checkout. Login é OPCIONAL: com token de cliente, o pedido fica vinculado
   * à conta; sem token, é criado como convidado.
   */
  @Post()
  @Public()
  @UseGuards(OptionalJwtAuthGuard)
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @HttpCode(201)
  @ApiOperation({ summary: 'Cria um pedido (checkout; login opcional).' })
  async create(
    @Body() dto: CreateOrderDto,
    @CurrentUser() user?: AuthenticatedUser,
  ) {
    const customerId = user?.role === 'customer' ? user.sub : undefined;
    const order = await this.service.create(dto, customerId);
    return { order };
  }

  @Get()
  @Roles(...ADMIN_ROLES)
  @ApiBearerAuth()
  @ApiOperation({
    summary:
      'Lista pedidos (admin). Sem `page` retorna todos; com `page` retorna paginado.',
  })
  async findAll(@Query() query: QueryOrdersDto) {
    if (query.page !== undefined) {
      return this.service.findAllPaginated({
        page: query.page,
        limit: query.limit ?? 20,
        status: query.status,
        search: query.search,
        minTotal: query.minTotal,
        maxTotal: query.maxTotal,
      });
    }
    const orders = await this.service.findAll();
    return { orders };
  }

  @Get('me')
  @Roles('customer')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Pedidos do cliente autenticado.' })
  async findMine(@CurrentUser() user: AuthenticatedUser) {
    const orders = await this.service.findByCustomer(user.sub);
    return { orders };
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
      return { order: await this.service.findPublic(id, token) };
    }
    if (user && ADMIN_ROLES.includes(user.role)) {
      return { order: await this.service.findByIdForAdmin(id) };
    }
    if (user?.role === 'customer') {
      return { order: await this.service.findOwned(id, user.sub) };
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
    const order = await this.service.updateStatus(id, dto.status, user, ip);
    return { order };
  }

  @Get('export/csv')
  @Roles(...ADMIN_ROLES)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Exporta pedidos para CSV (admin).' })
  async exportCsv(@Res() res: Response) {
    const csv = await this.service.exportCsv();
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="pedidos-${new Date().toISOString().slice(0, 10)}.csv"`);
    res.send('﻿' + csv); // BOM para Excel reconhecer UTF-8
  }
}
