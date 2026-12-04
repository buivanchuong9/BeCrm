import { Global, Module } from '@nestjs/common';
import { LoadMetricsService } from './load-metrics.service';
import { LoadTestService } from './load-test.service';

@Global()
@Module({
  providers: [LoadMetricsService, LoadTestService],
  exports: [LoadMetricsService, LoadTestService],
})
export class LoadMetricsModule {}
