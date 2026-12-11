import { Module } from '@nestjs/common';
import { ObjectStorageModule } from '../../core/storage/object-storage.module';
import { ChatAccessService } from '../chat/chat-access.service';
import { ChatModule } from '../chat/chat.module';
import { StaffGroupsController } from './staff-chat.controller';
import { StaffChatService } from './staff-chat.service';
import { ASR_PROVIDER } from './voice/asr-provider';
import { QwenAsrProvider } from './voice/qwen-asr.provider';
import { VoiceController } from './voice/voice.controller';
import { VoiceService } from './voice/voice.service';

@Module({
  imports: [ObjectStorageModule, ChatModule],
  controllers: [StaffGroupsController, VoiceController],
  exports: [StaffChatService],
  providers: [
    ChatAccessService,
    StaffChatService,
    VoiceService,
    // Swap the speech engine here; nothing else knows which one is used.
    { provide: ASR_PROVIDER, useClass: QwenAsrProvider },
  ],
})
export class StaffChatModule {}
