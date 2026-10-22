import { Controller, Get, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Roles } from 'src/common/decorators/roles.decorator';
import { AppLogService } from './app-log.service';
import { OperationalMetricsService } from './operational-metrics.service';

@ApiTags('operations')
@ApiBearerAuth()
@Roles('superadmin')
@Controller('operations')
export class ObservabilityController {
  constructor(
    private readonly metrics: OperationalMetricsService,
    private readonly appLogs: AppLogService,
  ) {}

  @Get('metrics')
  @ApiOperation({
    summary: 'Métricas RED do processo da API (somente superadmin).',
  })
  metricsSnapshot() {
    return this.metrics.snapshot();
  }

  @Get('logs')
  @ApiOperation({
    summary: 'Avisos e erros recentes da API, de todas as lojas (somente superadmin).',
  })
  logs(
    @Query('page') page?: string,
    @Query('limit') limit?: string,
    @Query('level') level?: string,
    @Query('context') context?: string,
    @Query('tenant') tenant?: string,
    @Query('q') q?: string,
  ) {
    return this.appLogs.list(
      Math.max(1, Number(page) || 1),
      Math.min(100, Number(limit) || 50),
      { level, context, tenant, q },
    );
  }
}
