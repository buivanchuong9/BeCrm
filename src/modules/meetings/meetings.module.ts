import { Module } from '@nestjs/common';
import { LiveKitVideoProvider } from './livekit-video.provider';
import { MeetingAccessService } from './meeting-access.service';
import { MeetingDenialFilter } from './meeting-denial.filter';
import { MeetingRosterService } from './meeting-roster.service';
import { MeetingWebhookService } from './meeting-webhook.service';
import { MeetingService } from './meeting.service';
import {
  MeetingProviderController,
  PatientMeetingController,
  StaffMeetingController,
} from './meetings.controller';
import { VIDEO_PROVIDER } from './video-provider';

@Module({
  // Calls started from a chat use the same media server.
  exports: [VIDEO_PROVIDER],
  controllers: [PatientMeetingController, StaffMeetingController, MeetingProviderController],
  providers: [
    MeetingAccessService,
    MeetingDenialFilter,
    MeetingRosterService,
    MeetingService,
    MeetingWebhookService,
    { provide: VIDEO_PROVIDER, useClass: LiveKitVideoProvider },
  ],
})
export class MeetingsModule {}
