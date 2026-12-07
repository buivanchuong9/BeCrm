import {
  acceptedMeasurement,
  buildSeries,
  compareToBaseline,
  SeriesMeasurement,
} from './measurement-series';

const measured = (
  areaCm2: number | null,
  overrides: Partial<SeriesMeasurement> & { error?: number; reliability?: string } = {},
): SeriesMeasurement => ({
  algorithmVersion: 'lesion-measure/2.0.0',
  confirmedAt: new Date('2026-01-02'),
  revision: 1,
  ...overrides,
  measurements: {
    physical:
      areaCm2 === null
        ? null
        : { areaCm2, lengthMm: areaCm2 * 10, widthMm: areaCm2 * 5, perimeterMm: areaCm2 * 30 },
    uncertainty: areaCm2 === null ? null : { areaCm2: overrides.error ?? 0.05 },
    reliability: overrides.reliability ?? 'ESTIMATE',
  },
});
const visit = (id: string, day: number, ...revisions: SeriesMeasurement[]) => ({
  observationId: id,
  capturedAt: new Date(Date.UTC(2026, 0, day)),
  revisions,
});
const area = (result: ReturnType<typeof compareToBaseline>) =>
  result.changes.find((change) => change.key === 'areaCm2')!;

describe('compareToBaseline', () => {
  it('reports absolute and percentage change as baseline minus current', () => {
    const change = area(compareToBaseline(measured(4), measured(3)));
    expect(change).toMatchObject({ absoluteChange: 1, reductionPercent: 25, missingReason: null });
    expect(area(compareToBaseline(measured(4), measured(5))).reductionPercent).toBe(-25);
  });

  it('keeps a change from zero absolute only, with the reason', () => {
    const change = area(compareToBaseline(measured(0), measured(1)));
    expect(change.reductionPercent).toBeNull();
    expect(change.absoluteChange).toBe(-1);
    expect(change.missingReason).toContain('bằng 0');
  });

  it.each([
    ['no baseline', null, measured(1), 'mốc ban đầu'],
    ['unmeasured visit', measured(1), null, 'chưa được đo'],
    ['no calibration now', measured(1), measured(null), 'không có số đo theo cm²'],
    ['no calibration before', measured(null), measured(1), 'Mốc ban đầu không có'],
    [
      'a different algorithm',
      measured(1),
      measured(1, { algorithmVersion: 'lesion-measure/1.0.0' }),
      'thuật toán khác',
    ],
  ])('gives no numbers with %s', (_name, baseline, current, reason) => {
    const result = compareToBaseline(baseline, current);
    expect(result.comparable).toBe(false);
    expect(result.reason).toContain(reason);
    expect(
      result.changes.every((c) => c.reductionPercent === null && c.absoluteChange === null),
    ).toBe(true);
  });

  it('says when a change is no larger than the detection error', () => {
    const small = compareToBaseline(measured(4, { error: 0.2 }), measured(3.9, { error: 0.2 }));
    expect(area(small).withinUncertainty).toBe(true);
    expect(area(compareToBaseline(measured(4), measured(3))).withinUncertainty).toBe(false);
  });

  it('flags weak or unconfirmed evidence', () => {
    const result = compareToBaseline(
      measured(4, { reliability: 'LOW' }),
      measured(3, { confirmedAt: null }),
    );
    expect(result).toMatchObject({ comparable: true, lowConfidence: true, unconfirmed: true });
  });
});

describe('buildSeries', () => {
  it('prefers a confirmed revision over a newer unconfirmed one', () => {
    const confirmed = measured(4, { revision: 1 });
    const draft = measured(9, { revision: 2, confirmedAt: null });
    expect(acceptedMeasurement([draft, confirmed])).toBe(confirmed);
    expect(acceptedMeasurement([draft])).toBe(draft);
    expect(acceptedMeasurement([])).toBeNull();
  });

  it('orders visits by capture time and takes the first calibrated one as baseline', () => {
    const series = buildSeries([
      visit('c', 20, measured(2)),
      visit('a', 1, measured(null)),
      visit('b', 10, measured(4)),
    ]);
    expect(series.baselineObservationId).toBe('b');
    expect(series.visits.map((v) => v.observationId)).toEqual(['a', 'b', 'c']);
    expect(series.visits[0].comparison).toBeNull();
    expect(series.visits[1].comparison).toBeNull();
    expect(area(series.visits[2].comparison!).reductionPercent).toBe(50);
  });

  it('compares every later visit with a chosen baseline', () => {
    const series = buildSeries(
      [visit('a', 1, measured(8)), visit('b', 10, measured(4)), visit('c', 20, measured(2))],
      'b',
    );
    expect(series.visits[0].comparison).toBeNull();
    expect(area(series.visits[2].comparison!).reductionPercent).toBe(50);
  });

  it('has no baseline when no visit is calibrated', () => {
    const series = buildSeries([visit('a', 1), visit('b', 2, measured(null))]);
    expect(series.baselineObservationId).toBeNull();
    expect(series.visits[1].comparison!.comparable).toBe(false);
  });
});
