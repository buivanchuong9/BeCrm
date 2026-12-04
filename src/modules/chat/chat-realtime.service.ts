import { Inject, Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { randomUUID } from 'crypto';
import { Response } from 'express';
import type Redis from 'ioredis';
import { REDIS_CLIENT } from '../../core/cache/redis.module';

export type ChatSide = 'patient' | 'staff';
/** Signals only: no message text, name or id of a person ever travels here. */
export interface ChatSignal {
  type: 'changed' | 'typing';
  side?: ChatSide;
  /** Only new messages: reactions, pins and read state are as they were. */
  only?: 'messages';
}

const CHANNEL = 'chat:signals';
const HEARTBEAT_MS = 15_000;
const PRESENCE_MS = 40_000;
/** The client reconnects, so access is checked again at least this often. */
const MAX_STREAM_MS = 5 * 60_000;
const MAX_STREAMS_PER_USER = 6;

const presenceKey = (conversationId: string, side: ChatSide) =>
  `chat:presence:${conversationId}:${side}`;

/**
 * Server-sent events for open conversations. Signals go through Redis so that
 * every API process delivers them. Losing one is harmless: clients still poll.
 */
@Injectable()
export class ChatRealtimeService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(ChatRealtimeService.name);
  private readonly streams = new Map<string, Set<Response>>();
  private readonly perUser = new Map<string, number>();
  private subscriber?: Redis;

  constructor(@Inject(REDIS_CLIENT) private readonly redis: Redis) {}

  async onModuleInit(): Promise<void> {
    this.subscriber = this.redis.duplicate();
    this.subscriber.on('error', (error) => this.logger.warn(`chat signals: ${error.message}`));
    this.subscriber.on('message', (_channel, raw) => {
      const { conversationId, signal } = JSON.parse(raw) as {
        conversationId: string;
        signal: ChatSignal;
      };
      for (const res of this.streams.get(conversationId) ?? []) {
        res.write(`data: ${JSON.stringify(signal)}\n\n`);
      }
    });
    await this.subscriber.subscribe(CHANNEL).catch((error: Error) => {
      this.logger.warn(`chat signals unavailable: ${error.message}`);
    });
  }

  async onModuleDestroy(): Promise<void> {
    this.endAll();
    this.subscriber?.disconnect();
  }

  endAll(): void {
    for (const set of this.streams.values()) for (const res of set) res.end();
  }

  /** Best effort: the action it reports has already succeeded. */
  async publish(conversationId: string, signal: ChatSignal): Promise<void> {
    await this.redis
      .publish(CHANNEL, JSON.stringify({ conversationId, signal }))
      .catch((error: Error) => this.logger.warn(`chat publish failed: ${error.message}`));
  }

  async isOnline(conversationId: string, side: ChatSide): Promise<boolean> {
    return this.redis
      .zcount(presenceKey(conversationId, side), Date.now(), '+inf')
      .then((count) => count > 0)
      .catch(() => false);
  }

  /** The caller must already have been authorised for the conversation. */
  async open(conversationId: string, userId: string, side: ChatSide, res: Response) {
    const mine = this.perUser.get(userId) ?? 0;
    if (mine >= MAX_STREAMS_PER_USER) {
      res.status(204).end(); // enough tabs already; this one keeps polling
      return;
    }
    this.perUser.set(userId, mine + 1);
    res.status(200);
    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-store, no-transform');
    // Tells nginx not to hold events back, without changing its configuration.
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders();
    res.write(': open\n\n');

    const set = this.streams.get(conversationId) ?? new Set<Response>();
    this.streams.set(conversationId, set.add(res));
    const connection = randomUUID();
    const key = presenceKey(conversationId, side);
    const beat = () =>
      this.redis
        .multi()
        .zadd(key, Date.now() + PRESENCE_MS, connection)
        .zremrangebyscore(key, '-inf', Date.now())
        .pexpire(key, PRESENCE_MS)
        .exec()
        .catch(() => undefined);
    const heartbeat = setInterval(() => {
      res.write(': ping\n\n');
      void beat();
    }, HEARTBEAT_MS);
    const limit = setTimeout(() => res.end(), MAX_STREAM_MS);

    res.on('close', () => {
      clearInterval(heartbeat);
      clearTimeout(limit);
      set.delete(res);
      if (set.size === 0) this.streams.delete(conversationId);
      const left = (this.perUser.get(userId) ?? 1) - 1;
      if (left > 0) this.perUser.set(userId, left);
      else this.perUser.delete(userId);
      void this.redis
        .zrem(key, connection)
        .then(() => this.publish(conversationId, { type: 'changed' }))
        .catch(() => undefined);
    });
    await beat();
    await this.publish(conversationId, { type: 'changed' });
  }
}
