import { Injectable, OnModuleDestroy } from '@nestjs/common';
import { randomUUID } from 'crypto';
import { Worker } from 'worker_threads';

export const LOAD_TEST_HEADER = 'x-load-test';
export const LOAD_STEPS = [5, 20, 50, 100];

export interface LoadStep {
  users: number;
  requestsPerSecond: number;
  p50Ms: number;
  p95Ms: number;
  p99Ms: number;
  successPercent: number;
  failed: number;
}

export interface LoadTestState {
  running: boolean;
  secondsPerStep: number;
  startedAt: string | null;
  currentUsers: number | null;
  steps: LoadStep[];
  error: string | null;
}

// Runs on its own thread so that making the requests takes as little as possible
// from the thread that answers them.
const GENERATOR = `
const { parentPort, workerData } = require('worker_threads');
const { url, header, key, steps, seconds } = workerData;
(async () => {
  for (const users of steps) {
    parentPort.postMessage({ users });
    const times = [];
    let ok = 0;
    const started = Date.now();
    const until = started + seconds * 1000;
    await Promise.all(Array.from({ length: users }, async () => {
      while (Date.now() < until) {
        const at = performance.now();
        try {
          const res = await fetch(url, { headers: { [header]: key }, signal: AbortSignal.timeout(10000) });
          await res.arrayBuffer();
          if (res.status < 400) ok += 1;
        } catch {}
        times.push(performance.now() - at);
      }
    }));
    times.sort((a, b) => a - b);
    const at = (p) => Math.round(times[Math.floor((times.length - 1) * p)] || 0);
    parentPort.postMessage({
      result: {
        users,
        requestsPerSecond: Math.round(times.length / ((Date.now() - started) / 1000)),
        p50Ms: at(0.5),
        p95Ms: at(0.95),
        p99Ms: at(0.99),
        successPercent: times.length ? Math.round((ok / times.length) * 1000) / 10 : 0,
        failed: times.length - ok,
      },
    });
  }
})();
`;

/**
 * A bounded self-test: one run at a time, fixed steps, this process's own health
 * check only. Its requests carry a random key that exists just for the run, which
 * is what lets them past the rate limit.
 */
@Injectable()
export class LoadTestService implements OnModuleDestroy {
  private worker: Worker | null = null;
  private key: string | null = null;
  private state: LoadTestState = {
    running: false,
    secondsPerStep: 0,
    startedAt: null,
    currentUsers: null,
    steps: [],
    error: null,
  };

  isOwnRequest(value: unknown): boolean {
    return this.key !== null && value === this.key;
  }

  current(): LoadTestState {
    return this.state;
  }

  /** False when a run is already going. */
  start(port: number, secondsPerStep: number, steps = LOAD_STEPS): boolean {
    if (this.worker) return false;
    this.key = randomUUID();
    this.state = {
      running: true,
      secondsPerStep,
      startedAt: new Date().toISOString(),
      currentUsers: null,
      steps: [],
      error: null,
    };
    const worker = new Worker(GENERATOR, {
      eval: true,
      workerData: {
        url: `http://127.0.0.1:${port}/health/ready`,
        header: LOAD_TEST_HEADER,
        key: this.key,
        steps,
        seconds: secondsPerStep,
      },
    });
    this.worker = worker;
    worker.on('message', (message: { users?: number; result?: LoadStep }) => {
      if (message.users) this.state.currentUsers = message.users;
      if (message.result) this.state.steps.push(message.result);
    });
    worker.on('error', (error) => (this.state.error = error.message));
    worker.on('exit', () => {
      if (this.worker !== worker) return;
      this.worker = null;
      this.key = null;
      this.state.running = false;
      this.state.currentUsers = null;
    });
    return true;
  }

  async stop(): Promise<void> {
    await this.worker?.terminate();
  }

  async onModuleDestroy(): Promise<void> {
    await this.stop();
  }
}
