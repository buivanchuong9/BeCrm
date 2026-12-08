/** The only thing the meeting module knows about the media server. */
export const VIDEO_PROVIDER = Symbol('VIDEO_PROVIDER');

export interface ProviderEvent {
  id: string;
  type: string;
  createdAt: Date;
  roomName: string | null;
  identity: string | null;
  /** Differs between two connections of the same identity. */
  sessionId: string | null;
}

export interface VideoProvider {
  /** New calls and tokens are allowed. */
  readonly enabled: boolean;
  /** Credentials are present, so rooms can still be closed when calls are switched off. */
  readonly configured: boolean;
  /** Address the browser connects to. */
  readonly clientUrl: string;
  /** Creating a room that already exists is not an error. */
  ensureRoom(roomName: string): Promise<void>;
  /** Who is connected right now; empty for a room that does not exist. */
  listIdentities(roomName: string): Promise<string[]>;
  /** Disconnects everyone. Closing a room that is already gone is not an error. */
  closeRoom(roomName: string): Promise<void>;
  /** A credential for one identity in one room: camera and microphone, nothing else. */
  issueToken(roomName: string, identity: string, ttlSeconds: number): Promise<string>;
  /** Throws unless the signature matches this exact body. */
  verifyWebhook(body: string, authorization: string | undefined): Promise<ProviderEvent>;
}
