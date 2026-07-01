import { Body, Controller, Delete, Get, HttpCode, Param, Post, Put, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Public } from 'src/common/decorators/public.decorator';
import { Roles } from 'src/common/decorators/roles.decorator';
import { ADMIN_ROLES } from 'src/common/roles';
import { CouponsService } from './coupons.service';
import { CreateCouponDto, UpdateCouponDto } from './dto/create-coupon.dto';
import { QueryCouponsDto } from './dto/query-coupons.dto';

@ApiTags('coupons')
@Controller('coupons')
export class CouponsController {
  constructor(private readonly service: CouponsService) {}

  @Get()
  @Roles(...ADMIN_ROLES)
  @ApiBearerAuth()
  @ApiOperation({
    summary:
      'Lista cupons (admin). Sem `page` retorna todos; com `page` retorna paginado.',
  })
  async findAll(@Query() query: QueryCouponsDto) {
    if (query.page !== undefined) {
      return this.service.findAllPaginated(query.page, query.limit ?? 20);
    }
    return { coupons: await this.service.findAll() };
  }

  @Post()
  @Roles(...ADMIN_ROLES)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Cria um cupom (admin).' })
  async create(@Body() dto: CreateCouponDto) {
    return { coupon: await this.service.create(dto) };
  }

  @Put(':id')
  @Roles(...ADMIN_ROLES)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Atualiza um cupom (admin).' })
  async update(@Param('id') id: string, @Body() dto: UpdateCouponDto) {
    return { coupon: await this.service.update(id, dto) };
  }

  @Delete(':id')
  @Roles(...ADMIN_ROLES)
  @ApiBearerAuth()
  @HttpCode(200)
  @ApiOperation({ summary: 'Remove um cupom (admin).' })
  async remove(@Param('id') id: string) {
    await this.service.remove(id);
    return { success: true };
  }

  @Get('validate')
  @Public()
  @ApiOperation({ summary: 'Valida um cupom para um subtotal (checkout).' })
  async validate(@Query('code') code: string, @Query('subtotal') subtotal: string) {
    const { coupon, discountAmount } = await this.service.validate(code, parseInt(subtotal, 10));
    return { coupon: { code: coupon.code, type: coupon.type, value: coupon.value }, discountAmount };
  }
}
