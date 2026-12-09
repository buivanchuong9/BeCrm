import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  AccessToken,
  RoomServiceClient,
  ServerError,
  TrackSource,
  WebhookReceiver,
} from 'livekit-server-sdk';
import type { AppConfiguration } from '../../core/configuration/configuration';
import { AppError } from '../../core/errors/app-error';
import { ERROR_CATALOG } from '../../core/errors/error-codes';
import { MAX_PARTICIPANTS } from './meeting-rules';
import { ProviderEvent, VideoProvider } from './video-provider';

/**
 * What an admitted seat may publish: camera, microphone and the screen picture. Not the
 * audio of a shared screen. The same list sits in the credential and in the rights the server
 * grants, but a credential starts with canPublish=false, so nothing is allowed before admission.
 */
const PUBLISH_SOURCES = [TrackSource.CAMERA, TrackSource.MICROPHONE, TrackSource.SCREEN_SHARE];

/** How long LiveKit keeps an empty room; the next token request recreates it. */
const EMPTY_ROOM_SECONDS = 10 * 60;

@Injectable()
export class LiveKitVideoProvider implements VideoProvider {
  private readonly logger = new Logger(LiveKitVideoProvider.name);
  private readonly config: AppConfiguration['meetings'];

  constructor(config: ConfigService<AppConfiguration, true>) {
    this.config = config.get('meetings', { infer: true });
  }

  get enabled(): boolean {
    return this.config.enabled;
  }

  get configured(): boolean {
    const { apiKey, apiSecret, livekitApiUrl } = this.config;
    return !!(apiKey && apiSecret && livekitApiUrl);
  }

  get clientUrl(): string {
    return this.config.livekitUrl;
  }

  async ensureRoom(roomName: string): Promise<void> {
    await this.call('createRoom', () =>
      this.rooms().createRoom({
        name: roomName,
        maxParticipants: MAX_PARTICIPANTS,
        emptyTimeout: EMPTY_ROOM_SECONDS,
      }),
    );
  }

  async listIdentities(roomName: string): Promise<string[]> {
    return this.call('listParticipants', async () => {
      try {
        return (await this.rooms().listParticipants(roomName)).map((p) => p.identity);
      } catch (error) {
        if (error instanceof ServerError && error.status === 404) return [];
        throw error;
      }
    });
  }

  async removeParticipant(roomName: string, identity: string): Promise<void> {
    await this.call('removeParticipant', async () => {
      try {
        await this.rooms().removeParticipant(roomName, identity);
      } catch (error) {
        if (!(error instanceof ServerError && error.status === 404)) throw error;
      }
    });
  }

  async closeRoom(roomName: string): Promise<void> {
    await this.call('deleteRoom', async () => {
      try {
        await this.rooms().deleteRoom(roomName);
      } catch (error) {
        if (!(error instanceof ServerError && error.status === 404)) throw error;
      }
    });
  }

  async setMediaAccess(roomName: string, identity: string, allowed: boolean): Promise<void> {
    await this.call('updateParticipant', async () => {
      try {
        await this.rooms().updateParticipant(roomName, identity, {
          permission: this.permissions(allowed),
        });
      } catch (error) {
        if (!(error instanceof ServerError && error.status === 404)) throw error;
      }
    });
  }

  private permissions(allowed: boolean) {
    return {
      canSubscribe: allowed,
      canPublish: allowed,
      canPublishSources: PUBLISH_SOURCES,
      canPublishData: false,
      canUpdateMetadata: false,
      hidden: false,
      recorder: false,
      agent: false,
    };
  }

  async issueToken(
    roomName: string,
    identity: string,
    ttlSeconds: number,
    options: { gated?: boolean } = {},
  ): Promise<string> {
    const token = new AccessToken(this.config.apiKey, this.config.apiSecret, {
      identity,
      ttl: ttlSeconds,
    });
    // Every permission is spelled out: LiveKit grants what is left unsaid.
    token.addGrant({
      room: roomName,
      roomJoin: true,
      canPublish: !options.gated,
      canPublishSources: PUBLISH_SOURCES,
      canSubscribe: !options.gated,
      canPublishData: false,
      canUpdateOwnMetadata: false,
      roomCreate: false,
      roomAdmin: false,
      roomList: false,
      roomRecord: false,
      ingressAdmin: false,
      hidden: false,
      recorder: false,
      agent: false,
    });
    return token.toJwt();
  }

  async verifyWebhook(body: string, authorization: string | undefined): Promise<ProviderEvent> {
    const receiver = new WebhookReceiver(this.config.apiKey, this.config.apiSecret);
    const event = await receiver.receive(body, authorization);
    return {
      id: event.id,
      type: event.event,
      createdAt: new Date(Number(event.createdAt) * 1000),
      roomName: event.room?.name || null,
      identity: event.participant?.identity || null,
      sessionId: event.participant?.sid || null,
    };
  }

  private rooms(): RoomServiceClient {
    return new RoomServiceClient(
      this.config.livekitApiUrl,
      this.config.apiKey,
      this.config.apiSecret,
      { requestTimeout: 5 },
    );
  }

  private async call<T>(operation: string, run: () => Promise<T>): Promise<T> {
    try {
      return await run();
    } catch (error) {
      // The SDK's message may quote the request; only the operation and kind are logged.
      this.logger.warn(
        `LiveKit ${operation} failed: ${error instanceof Error ? error.name : 'unknown'}`,
      );
      throw new AppError(
        'MEETING_PROVIDER_UNAVAILABLE',
        ERROR_CATALOG.MEETING_PROVIDER_UNAVAILABLE.message,
      );
    }
  }
}
