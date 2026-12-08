import { Module } from '@nestjs/common';
import { ObjectStorageModule } from '../../core/storage/object-storage.module';
import { ChatAccessService } from '../chat/chat-access.service';
import { ChatModule } from '../chat/chat.module';
import { StaffGroupsController } from './staff-chat.controller';
import { StaffChatService } from './staff-chat.service';

@Module({
  imports: [ObjectStorageModule, ChatModule],
  controllers: [StaffGroupsController],
  exports: [StaffChatService],
  providers: [ChatAccessService, StaffChatService],
})
export class StaffChatModule {}
