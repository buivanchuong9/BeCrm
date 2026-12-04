import { SystemLoadController } from './system-load.controller';
import { Module } from '@nestjs/common';
import { HealthController } from './health.controller';

@Module({
  controllers: [HealthController, SystemLoadController],
})
export class HealthModule {}
