import { Controller, Get } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Roles } from 'src/common/decorators/roles.decorator';
import { OperationalMetricsService } from './operational-metrics.service';

@ApiTags('operations')
@ApiBearerAuth()
@Roles('superadmin')
@Controller('operations')
export class ObservabilityController {
  constructor(private readonly metrics: OperationalMetricsService) {}

  @Get('metrics')
  @ApiOperation({
    summary: 'Métricas RED do processo da API (somente superadmin).',
  })
  metricsSnapshot() {
    return this.metrics.snapshot();
  }
}
