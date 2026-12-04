import { Module } from '@nestjs/common';
import { ChatAccessService } from '../chat/chat-access.service';
import { StaffGroupsController } from './staff-chat.controller';
import { StaffChatService } from './staff-chat.service';

@Module({
  controllers: [StaffGroupsController],
  providers: [ChatAccessService, StaffChatService],
})
export class StaffChatModule {}
