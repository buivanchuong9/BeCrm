import { LoadMetricsService } from './load-metrics.service';

describe('LoadMetricsService', () => {
  it('summarises the last minute and drops what is older', () => {
    const metrics = new LoadMetricsService();
    const now = 1_000_000_000;
    metrics.record('GET /old', 200, 5, now - 120_000);
    for (let ms = 1; ms <= 100; ms += 1) metrics.record('GET /a', 200, ms, now - 2_000);
    metrics.record('POST /b', 429, 1, now - 1_000);
    metrics.record('POST /b', 500, 1, now - 1_000);
    const snapshot = metrics.snapshot(now);
    expect(snapshot.lastMinute).toMatchObject({ requests: 102, errors: 1, limited: 1, p95Ms: 95 });
    expect(snapshot.history).toHaveLength(60);
    expect(snapshot.topRoutes.map((r) => r.route)).toEqual(['GET /a', 'POST /b']);
    metrics.onModuleDestroy();
  });
});
