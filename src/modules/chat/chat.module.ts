import { Module } from '@nestjs/common';
import { ChatAccessService } from './chat-access.service';
import { ChatAttachmentsService } from './chat-attachments.service';
import { ChatConversationsService } from './chat-conversations.service';
import { ChatMessagesService } from './chat-messages.service';
import { ChatRealtimeService } from './chat-realtime.service';
import { ChatController, PatientChatController, StaffChatController } from './chat.controller';

@Module({
  controllers: [PatientChatController, StaffChatController, ChatController],
  exports: [ChatRealtimeService],
  providers: [
    ChatAccessService,
    ChatConversationsService,
    ChatMessagesService,
    ChatAttachmentsService,
    ChatRealtimeService,
  ],
})
export class ChatModule {}
