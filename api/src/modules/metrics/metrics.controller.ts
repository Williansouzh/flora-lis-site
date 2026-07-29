import {
  Controller,
  DefaultValuePipe,
  Get,
  ParseIntPipe,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Roles } from 'src/common/decorators/roles.decorator';
import { ADMIN_ROLES } from 'src/common/roles';
import { MetricsService } from './metrics.service';
import { FunnelService } from './funnel.service';

/** KPIs de estoque e vendas (somente admin). */
@ApiTags('metrics')
@ApiBearerAuth()
@Roles(...ADMIN_ROLES)
@Controller('metrics')
export class MetricsController {
  constructor(
    private readonly service: MetricsService,
    private readonly funnel: FunnelService,
  ) {}

  @Get()
  @ApiOperation({ summary: 'Visão consolidada de KPIs (período em dias).' })
  async overview(
    @Query('days', new DefaultValuePipe(30), ParseIntPipe) days: number,
  ) {
    const safeDays = Math.min(Math.max(days, 1), 365);
    return this.service.overview(safeDays);
  }

  @Get('revenue-chart')
  @ApiOperation({ summary: 'Faturamento diário (últimos N dias).' })
  async revenueChart(
    @Query('days', new DefaultValuePipe(30), ParseIntPipe) days: number,
  ) {
    const safeDays = Math.min(Math.max(days, 1), 90);
    return { data: await this.service.dailyRevenue(safeDays) };
  }

  @Get('funnel')
  @ApiOperation({ summary: 'Funil de conversão da vitrine (últimos N dias).' })
  async funnelSummary(
    @Query('days', new DefaultValuePipe(30), ParseIntPipe) days: number,
  ) {
    const safeDays = Math.min(Math.max(days, 1), 90);
    return this.funnel.summary(safeDays);
  }
}
