import { Module } from '@nestjs/common';
import { VisitsModule } from '../visits/visits.module';
import { DictationController } from './dictation.controller';
import { DictationService } from './dictation.service';

@Module({
  imports: [VisitsModule],
  controllers: [DictationController],
  providers: [DictationService],
})
export class DictationModule {}
