import { Module } from '@nestjs/common';
import { ChatAccessService } from './chat-access.service';
import { ChatConversationsService } from './chat-conversations.service';
import { ChatMessagesService } from './chat-messages.service';
import { ChatController, PatientChatController, StaffChatController } from './chat.controller';

@Module({
  controllers: [PatientChatController, StaffChatController, ChatController],
  providers: [ChatAccessService, ChatConversationsService, ChatMessagesService],
})
export class ChatModule {}
