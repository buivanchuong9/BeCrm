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
  /**
   * Disconnects one identity and leaves the room and everyone else alone. A person who is
   * not there, or a room that is gone, is not an error. It does NOT stop that identity from
   * connecting again with a credential it already holds: callers must refuse the next join.
   */
  removeParticipant(roomName: string, identity: string): Promise<void>;
  /** Disconnects everyone. Closing a room that is already gone is not an error. */
  closeRoom(roomName: string): Promise<void>;
  /**
   * A credential for one identity in one room: camera and microphone, nothing else.
   * `gated` credentials join with NO right to publish or subscribe. Media rights are then
   * given, and taken back, by the server alone (`setMediaAccess`), so a credential that
   * leaks or outlives its seat opens a room that shows and carries nothing.
   */
  issueToken(
    roomName: string,
    identity: string,
    ttlSeconds: number,
    options?: { gated?: boolean },
  ): Promise<string>;
  /**
   * Grants or withdraws the right to publish and subscribe of one connected identity, in
   * effect at once and for that connection only: a new connection starts from the rights in
   * its credential again. An identity that is not connected is not an error.
   */
  setMediaAccess(roomName: string, identity: string, allowed: boolean): Promise<void>;
  /** Throws unless the signature matches this exact body. */
  verifyWebhook(body: string, authorization: string | undefined): Promise<ProviderEvent>;
}
