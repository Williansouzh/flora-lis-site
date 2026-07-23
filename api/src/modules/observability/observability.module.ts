import { Global, Module } from '@nestjs/common';
import { ObservabilityController } from './observability.controller';
import { OperationalMetricsService } from './operational-metrics.service';

@Global()
@Module({
  controllers: [ObservabilityController],
  providers: [OperationalMetricsService],
  exports: [OperationalMetricsService],
})
export class ObservabilityModule {}
