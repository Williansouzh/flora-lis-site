import { Global, Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { AppLogService } from './app-log.service';
import { ObservabilityController } from './observability.controller';
import { OperationalMetricsService } from './operational-metrics.service';
import { AppLog, AppLogSchema } from './schemas/app-log.schema';

@Global()
@Module({
  imports: [
    MongooseModule.forFeature([{ name: AppLog.name, schema: AppLogSchema }]),
  ],
  controllers: [ObservabilityController],
  providers: [OperationalMetricsService, AppLogService],
  exports: [OperationalMetricsService],
})
export class ObservabilityModule {}
