import { Module } from '@nestjs/common';
import { ObjectStorageModule } from '../../core/storage/object-storage.module';
import { LabController } from './lab.controller';
import { LabService } from './lab.service';

@Module({
  imports: [ObjectStorageModule],
  controllers: [LabController],
  providers: [LabService],
})
export class LabModule {}
