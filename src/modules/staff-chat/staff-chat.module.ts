import { Module } from '@nestjs/common';
import { ObjectStorageModule } from '../../core/storage/object-storage.module';
import { ChatAccessService } from '../chat/chat-access.service';
import { StaffGroupsController } from './staff-chat.controller';
import { StaffChatService } from './staff-chat.service';

@Module({
  imports: [ObjectStorageModule],
  controllers: [StaffGroupsController],
  providers: [ChatAccessService, StaffChatService],
})
export class StaffChatModule {}
