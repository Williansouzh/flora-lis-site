import { Body, Controller, Get, HttpCode, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { Public } from 'src/common/decorators/public.decorator';
import { Roles } from 'src/common/decorators/roles.decorator';
import { ADMIN_ROLES } from 'src/common/roles';
import { CustomOrdersService } from './custom-orders.service';
import { CreateCustomOrderRequestDto } from './dto/create-custom-order-request.dto';
import { QueryCustomOrderRequestDto } from './dto/query-custom-order-request.dto';
import { UpdateCustomOrderRequestDto } from './dto/update-custom-order-request.dto';

@ApiTags('custom-orders')
@Controller('custom-orders')
export class CustomOrdersController {
  constructor(private readonly service: CustomOrdersService) {}

  /** Envia um pedido personalizado/cesta montada no configurador (público). */
  @Post()
  @Public()
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @HttpCode(201)
  @ApiOperation({ summary: 'Envia solicitação de pedido personalizado (público).' })
  async create(@Body() dto: CreateCustomOrderRequestDto) {
    const request = await this.service.create(dto);
    return { request };
  }

  /** Lista solicitações, com filtro opcional por status (admin). */
  @Get()
  @Roles(...ADMIN_ROLES)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Lista solicitações de pedido personalizado (admin).' })
  async findAll(@Query() query: QueryCustomOrderRequestDto) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const result = await this.service.findAll(page, limit, query.status);
    return {
      requests: result.items,
      total: result.total,
      page,
      limit,
      pages: Math.ceil(result.total / limit),
    };
  }

  /** Detalhe de uma solicitação (admin). */
  @Get(':id')
  @Roles(...ADMIN_ROLES)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Detalhe de uma solicitação de pedido personalizado (admin).' })
  async findOne(@Param('id') id: string) {
    const request = await this.service.findById(id);
    return { request };
  }

  /** Orça, aprova, rejeita ou anota uma solicitação (admin). */
  @Patch(':id')
  @Roles(...ADMIN_ROLES)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Atualiza status/orçamento de uma solicitação (admin).' })
  async update(@Param('id') id: string, @Body() dto: UpdateCustomOrderRequestDto) {
    const request = await this.service.update(id, dto);
    return { request };
  }
}
