import { Body, Controller, Delete, Get, HttpCode, Param, Post, Put, Query } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { Public } from 'src/common/decorators/public.decorator';
import { Roles } from 'src/common/decorators/roles.decorator';
import { ADMIN_ROLES } from 'src/common/roles';
import { CouponsService } from './coupons.service';
import { CreateCouponDto, UpdateCouponDto } from './dto/create-coupon.dto';
import { QueryCouponsDto } from './dto/query-coupons.dto';
import { CouponValidationResponseDto } from './dto/coupon-validation-response.dto';

@ApiTags('coupons')
@Controller('coupons')
export class CouponsController {
  constructor(private readonly service: CouponsService) {}

  @Get()
  @Roles(...ADMIN_ROLES)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Lista cupons paginados (admin; máximo 100 por página).',
  })
  async findAll(@Query() query: QueryCouponsDto) {
    return this.service.findAllPaginated(query.page ?? 1, query.limit ?? 20);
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
  @ApiOkResponse({ type: CouponValidationResponseDto })
  async validate(
    @Query('code') code: string,
    @Query('subtotal') subtotal: string,
    @Query('email') email?: string,
  ) {
    const {
      coupon,
      pricingVersion,
      adjustments,
      discountAmount,
      freeShipping,
    } = await this.service.validate(
      code,
      Number(subtotal),
      email,
    );
    return {
      coupon: { code: coupon.code, type: coupon.type, value: coupon.value },
      pricingVersion,
      adjustments: adjustments.map(({ kind, target, amount, label }) => ({
        kind,
        target,
        amount,
        label,
      })),
      discountAmount,
      freeShipping,
    };
  }

  /** Quanto o cupom trouxe de receita — o número que justifica o desconto. */
  @Get(':id/performance')
  @Roles(...ADMIN_ROLES)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Usos, receita e clientes únicos de um cupom (admin).' })
  async performance(@Param('id') id: string) {
    const coupon = await this.service.findById(id);
    return {
      coupon: { id: coupon.id, code: coupon.code, ruleType: coupon.ruleType },
      ...(await this.service.performance(id)),
    };
  }
}
