// What the rest of the backend knows about speech recognition. Engine-specific request
// logic stays in one implementation of this interface.

export const ASR_PROVIDER = Symbol('ASR_PROVIDER');

export interface AsrResult {
  text: string;
  model: string;
  /** Null when the engine could not say which weights it runs. */
  modelRevision: string | null;
  audioDurationMs: number;
  /** Time the engine reported for itself. */
  processingTimeMs: number;
}

export type AsrFailure =
  'unavailable' | 'timeout' | 'busy' | 'no_speech' | 'too_long' | 'invalid_audio';

/** `detail` is a short machine code for logs; it never holds anything that was said. */
export class AsrError extends Error {
  constructor(
    readonly kind: AsrFailure,
    readonly detail = '',
  ) {
    super(kind);
    this.name = 'AsrError';
  }
}

/**
 * Batch recognition: one complete recording in, one transcript out. A streaming engine
 * would be a second interface with its own session transport, not a change to this one.
 */
export interface AsrProvider {
  readonly name: string;
  readonly configured: boolean;
  transcribe(wav: Buffer, signal: AbortSignal): Promise<AsrResult>;
}
