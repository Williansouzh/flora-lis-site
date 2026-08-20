import {
  Body,
  Controller,
  DefaultValuePipe,
  Get,
  HttpCode,
  ParseIntPipe,
  Post,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { RequireCapability } from 'src/common/decorators/require-capability.decorator';
import { Roles } from 'src/common/decorators/roles.decorator';
import { ADMIN_ROLES } from 'src/common/roles';
import { AnalyticsProjectionService } from './analytics-projection.service';
import { RebuildAnalyticsDto } from './dto/analytics.dto';
import {
  METRIC_DIMENSIONS,
  METRIC_LABELS,
  METRIC_COUNTERS,
  OPERATIONAL_METRICS,
  type OperationalMetric,
  ratesOf,
} from './operational-metrics.taxonomy';

/**
 * Leitura das projections operacionais. Números agregados por dia: nenhuma
 * rota daqui devolve pedido, cliente ou contato.
 */
@ApiTags('analytics')
@ApiBearerAuth()
@Roles(...ADMIN_ROLES)
@RequireCapability('finance.read')
@Controller('analytics')
export class AnalyticsController {
  constructor(private readonly projections: AnalyticsProjectionService) {}

  @Get('catalog')
  @ApiOperation({ summary: 'Métricas disponíveis, contadores e dimensão.' })
  catalog() {
    return {
      metrics: OPERATIONAL_METRICS.map((metric) => ({
        metric,
        label: METRIC_LABELS[metric],
        dimension: METRIC_DIMENSIONS[metric],
        counters: METRIC_COUNTERS[metric],
      })),
    };
  }

  @Get('operational')
  @ApiOperation({
    summary: 'Série diária de uma métrica operacional.',
    description:
      'Devolve contadores por dia e os totais do período; as taxas são ' +
      'calculadas na leitura, nunca guardadas.',
  })
  async operational(
    @Query('metric') metric: OperationalMetric,
    @Query('days', new DefaultValuePipe(30), ParseIntPipe) days: number,
  ) {
    const safeMetric = OPERATIONAL_METRICS.includes(metric)
      ? metric
      : 'margin';
    const safeDays = Math.min(Math.max(days, 1), 90);
    const result = await this.projections.series(safeMetric, safeDays);
    return { ...result, rates: ratesOf(safeMetric, result.totals) };
  }

  @Post('rebuild')
  @HttpCode(200)
  @ApiOperation({
    summary: 'Reconstrói os últimos N dias a partir dos fatos.',
    description:
      'Use quando um número parecer errado — em vez de corrigir contador, ' +
      'o dia é refeito. Também é o caminho para preencher o histórico.',
  })
  rebuild(@Body() dto: RebuildAnalyticsDto) {
    return this.projections.rebuild(dto.days ?? 7);
  }
}
