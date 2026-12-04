import { Injectable, OnModuleDestroy } from '@nestjs/common';
import { NextFunction, Request, Response } from 'express';
import { IntervalHistogram, monitorEventLoopDelay } from 'perf_hooks';
import { cpus } from 'os';

/** How much history is kept. */
const WINDOW_SECONDS = 300;
/** Enough for percentiles without letting a flood grow memory. */
const MAX_SAMPLES_PER_SECOND = 500;
/** Its own polling must not show up as load. */
const IGNORED = '/owner/system-load';

interface Second {
  at: number;
  requests: number;
  errors: number;
  limited: number;
  durations: number[];
  routes: Map<string, { count: number; totalMs: number }>;
}

const percentile = (sorted: number[], p: number) =>
  sorted.length
    ? Math.round(sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * p))])
    : 0;

/**
 * Counts what this process serves, in memory. Only route templates and numbers:
 * no ids, bodies or who asked. Each API process measures itself.
 */
@Injectable()
export class LoadMetricsService implements OnModuleDestroy {
  private readonly seconds: Second[] = [];
  private readonly loop: IntervalHistogram = monitorEventLoopDelay({ resolution: 20 });
  private cpu = { at: Date.now(), usage: process.cpuUsage(), percent: 0 };
  private inFlight = 0;
  private streams = 0;

  constructor() {
    this.loop.enable();
  }

  onModuleDestroy(): void {
    this.loop.disable();
  }

  readonly middleware = (req: Request, res: Response, next: NextFunction): void => {
    if (req.path.endsWith(IGNORED)) return next();
    const started = process.hrtime.bigint();
    let stream = false;
    this.inFlight += 1;
    // A live event stream stays open for minutes; it is a connection, not a slow request.
    const writeHead = res.writeHead.bind(res);
    res.writeHead = ((...args: Parameters<Response['writeHead']>) => {
      if (String(res.getHeader('content-type')).startsWith('text/event-stream')) {
        stream = true;
        this.inFlight -= 1;
        this.streams += 1;
      }
      return writeHead(...args);
    }) as Response['writeHead'];
    res.once('close', () => {
      if (stream) {
        this.streams -= 1;
        return;
      }
      this.inFlight -= 1;
      const ms = Number(process.hrtime.bigint() - started) / 1e6;
      const route = `${req.method} ${req.route?.path ?? '(khác)'}`;
      this.record(route, res.statusCode, ms);
    });
    next();
  };

  record(route: string, status: number, ms: number, now = Date.now()): void {
    const at = Math.floor(now / 1000);
    let second = this.seconds.at(-1);
    if (!second || second.at !== at) {
      second = { at, requests: 0, errors: 0, limited: 0, durations: [], routes: new Map() };
      this.seconds.push(second);
      this.trim(at);
    }
    second.requests += 1;
    if (status >= 500) second.errors += 1;
    if (status === 429) second.limited += 1;
    if (second.durations.length < MAX_SAMPLES_PER_SECOND) second.durations.push(ms);
    const entry = second.routes.get(route) ?? { count: 0, totalMs: 0 };
    entry.count += 1;
    entry.totalMs += ms;
    second.routes.set(route, entry);
  }

  snapshot(now = Date.now()) {
    const at = Math.floor(now / 1000);
    this.trim(at);
    const bySecond = new Map(this.seconds.map((s) => [s.at, s]));
    // The current second is still filling, so history ends just before it.
    const history = Array.from({ length: 60 }, (_, i) => {
      const second = bySecond.get(at - 60 + i);
      const sorted = [...(second?.durations ?? [])].sort((a, b) => a - b);
      return {
        at: (at - 60 + i) * 1000,
        requests: second?.requests ?? 0,
        errors: second?.errors ?? 0,
        limited: second?.limited ?? 0,
        p95Ms: percentile(sorted, 0.95),
      };
    });
    const minute = this.seconds.filter((s) => s.at >= at - 60);
    const sorted = minute.flatMap((s) => s.durations).sort((a, b) => a - b);
    const total = (pick: (s: Second) => number) => minute.reduce((sum, s) => sum + pick(s), 0);
    const routes = new Map<string, { count: number; totalMs: number }>();
    for (const second of minute) {
      for (const [route, value] of second.routes) {
        const entry = routes.get(route) ?? { count: 0, totalMs: 0 };
        entry.count += value.count;
        entry.totalMs += value.totalMs;
        routes.set(route, entry);
      }
    }
    const loopP99 = this.loop.count ? this.loop.percentile(99) / 1e6 : 0;
    this.loop.reset();
    const memory = process.memoryUsage();
    return {
      lastMinute: {
        requests: total((s) => s.requests),
        errors: total((s) => s.errors),
        limited: total((s) => s.limited),
        p50Ms: percentile(sorted, 0.5),
        p95Ms: percentile(sorted, 0.95),
        p99Ms: percentile(sorted, 0.99),
      },
      history,
      topRoutes: [...routes]
        .map(([route, v]) => ({ route, count: v.count, avgMs: Math.round(v.totalMs / v.count) }))
        .sort((a, b) => b.count * b.avgMs - a.count * a.avgMs)
        .slice(0, 10),
      process: {
        pid: process.pid,
        uptimeSeconds: Math.round(process.uptime()),
        cpuPercent: this.cpuPercent(now),
        cpuCores: cpus().length,
        rssMb: Math.round(memory.rss / 1048576),
        heapMb: Math.round(memory.heapUsed / 1048576),
        eventLoopP99Ms: Math.round(loopP99),
        inFlight: this.inFlight,
        liveStreams: this.streams,
      },
    };
  }

  /** Share of one core; Node runs application code on one. */
  private cpuPercent(now: number): number {
    const elapsed = now - this.cpu.at;
    if (elapsed >= 1000) {
      const { user, system } = process.cpuUsage(this.cpu.usage);
      this.cpu = {
        at: now,
        usage: process.cpuUsage(),
        percent: Math.round((user + system) / 10 / elapsed),
      };
    }
    return this.cpu.percent;
  }

  private trim(at: number): void {
    while (this.seconds.length && this.seconds[0].at < at - WINDOW_SECONDS) this.seconds.shift();
  }
}
