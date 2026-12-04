import { Global, Module } from '@nestjs/common';
import { LoadMetricsService } from './load-metrics.service';

@Global()
@Module({ providers: [LoadMetricsService], exports: [LoadMetricsService] })
export class LoadMetricsModule {}
