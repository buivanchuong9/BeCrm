import { Body, Controller, Get, HttpCode, HttpStatus, Inject, Post, Req } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ApiProperty } from '@nestjs/swagger';
import { IsIn } from 'class-validator';
import { Request } from 'express';
import { AppConfiguration } from '../../core/configuration/configuration';
import { ConflictAppError, ForbiddenAppError } from '../../core/errors/app-error';
import { LoadTestService } from '../../core/metrics/load-test.service';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type Redis from 'ioredis';
import { Roles } from '../../common/authorization/roles.decorator';
import { REDIS_CLIENT } from '../../core/cache/redis.module';
import { PrismaService } from '../../core/database/prisma.service';
import { LoadMetricsService } from '../../core/metrics/load-metrics.service';
import { Portal } from '../../core/security/portal.decorator';

class StartLoadTestRequest {
  @ApiProperty({ enum: [5, 10, 20] })
  @IsIn([5, 10, 20])
  secondsPerStep!: number;
}

/** Platform health for the super administrator: numbers only, no personal data. */
@ApiTags('system-load')
@ApiBearerAuth()
@Portal('admin')
@Roles('super_administrator')
@Controller({ path: 'owner/system-load', version: '1' })
export class SystemLoadController {
  constructor(
    private readonly metrics: LoadMetricsService,
    private readonly loadTest: LoadTestService,
    private readonly config: ConfigService<AppConfiguration, true>,
    private readonly prisma: PrismaService,
    @Inject(REDIS_CLIENT) private readonly redis: Redis,
  ) {}

  @Get()
  @ApiOperation({ summary: '[v2.9.9 NEW] Tải hiện tại của tiến trình API, database và Redis' })
  async current() {
    const [database, redis] = await Promise.all([this.database(), this.timed(this.redis.ping())]);
    return {
      data: {
        ...this.metrics.snapshot(),
        database,
        redis,
        testAllowed: !this.config.get('isProduction', { infer: true }),
        test: this.loadTest.current(),
      },
    };
  }

  @Post('test')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: '[v2.9.9 NEW] Tự đo chịu tải (không chạy trên production)' })
  startTest(@Body() dto: StartLoadTestRequest, @Req() req: Request) {
    if (this.config.get('isProduction', { infer: true })) {
      throw new ForbiddenAppError('AUTH_FORBIDDEN', 'Không được đo chịu tải trên production.');
    }
    // The port this very request arrived on.
    if (!this.loadTest.start(req.socket.localPort!, dto.secondsPerStep)) {
      throw new ConflictAppError('CONFLICT', 'Đang có một lượt đo chạy.');
    }
    return { data: this.loadTest.current() };
  }

  @Post('test/stop')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: '[v2.9.9 NEW] Dừng lượt đo đang chạy' })
  async stopTest() {
    await this.loadTest.stop();
    return { data: this.loadTest.current() };
  }

  private async database() {
    const ping = await this.timed(this.prisma.$queryRaw`SELECT 1`);
    if (!ping.ok) return { ...ping, connections: 0, active: 0, maxConnections: 0 };
    const [row] = await this.prisma.$queryRaw<
      Array<{ connections: number; active: number; max: number }>
    >`SELECT COUNT(*)::int AS connections,
             COUNT(*) FILTER (WHERE state = 'active')::int AS active,
             current_setting('max_connections')::int AS max
      FROM pg_stat_activity WHERE datname = current_database()`;
    return { ...ping, connections: row.connections, active: row.active, maxConnections: row.max };
  }

  private async timed(work: Promise<unknown>) {
    const started = Date.now();
    try {
      await work;
      return { ok: true, pingMs: Date.now() - started };
    } catch {
      return { ok: false, pingMs: Date.now() - started };
    }
  }
}
