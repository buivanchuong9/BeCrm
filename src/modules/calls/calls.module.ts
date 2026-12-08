import { Module } from '@nestjs/common';
import { ChatAccessService } from '../chat/chat-access.service';
import { MeetingsModule } from '../meetings/meetings.module';
import { StaffChatModule } from '../staff-chat/staff-chat.module';
import { PatientCallsController, StaffCallsController } from './calls.controller';
import { CallsService } from './calls.service';

@Module({
  imports: [MeetingsModule, StaffChatModule],
  controllers: [PatientCallsController, StaffCallsController],
  providers: [ChatAccessService, CallsService],
})
export class CallsModule {}
