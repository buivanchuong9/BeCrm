import { AsrError, AsrProvider, AsrResult } from './asr-provider';

/** Deterministic stand-in for tests. Never registered in the application. */
export class MockAsrProvider implements AsrProvider {
  readonly name = 'mock';
  readonly configured = true;
  calls = 0;
  private gate: Promise<void> = Promise.resolve();

  constructor(
    private readonly outcome: string | AsrError = 'Ờm, bệnh nhân bị ngứa khoảng ba ngày.',
  ) {}

  /** Keeps every call waiting until the returned function is called. */
  hold(): () => void {
    let release!: () => void;
    this.gate = new Promise((resolve) => (release = resolve));
    return release;
  }

  async transcribe(): Promise<AsrResult> {
    this.calls += 1;
    await this.gate;
    if (this.outcome instanceof AsrError) throw this.outcome;
    return {
      text: this.outcome,
      model: 'mock',
      modelRevision: null,
      audioDurationMs: 1_000,
      processingTimeMs: 1,
    };
  }
}
