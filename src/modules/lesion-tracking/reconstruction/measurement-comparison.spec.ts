import { compareMeasurements, reductionPercent } from './measurement-comparison';

const measured = (areaCm2: number, reliability = 'ESTIMATE') => ({
  pixel: { area: 1000 },
  physical: { areaCm2, lengthMm: 20, widthMm: 10 },
  reliability,
});

describe('lesion measurement comparison', () => {
  it('reports the reduction as (previous - current) / previous', () => {
    expect(reductionPercent(10, 6)).toBe(40);
    expect(reductionPercent(10, 12.5)).toBe(-25);
  });

  it('never divides by zero or accepts invalid values', () => {
    expect(reductionPercent(0, 3)).toBeNull();
    expect(reductionPercent(null, 3)).toBeNull();
    expect(reductionPercent(4, Number.NaN)).toBeNull();
    expect(reductionPercent(-4, 2)).toBeNull();
  });

  it('does not turn pixel counts into a change when calibration is missing', () => {
    const result = compareMeasurements({ pixel: { area: 5000 }, physical: null }, measured(2));
    expect(result.comparable).toBe(false);
    expect(result.changes.every((change) => change.reductionPercent === null)).toBe(true);
    expect(result.changes[0].missingReason).toContain('thẻ đo');
  });

  it('handles absent records', () => {
    expect(compareMeasurements(null, null).comparable).toBe(false);
  });

  it('explains a zero previous value', () => {
    const [area] = compareMeasurements(measured(0), measured(1)).changes;
    expect(area.missingReason).toContain('bằng 0');
  });

  it('flags low confidence and never claims recovery', () => {
    const result = compareMeasurements(measured(4, 'LOW'), measured(2));
    expect(result.changes[0].reductionPercent).toBe(50);
    expect(result.lowConfidence).toBe(true);
    expect(result.notes.join(' ')).toContain('không chứng minh');
  });
});

describe('compareMeasurements across algorithm versions', () => {
  it('gives no percentage when the two were measured differently', () => {
    const at = (version: string) => ({
      version,
      physical: { areaCm2: 4, lengthMm: 20, widthMm: 10 },
      reliability: 'ESTIMATE',
    });
    const result = compareMeasurements(at('lesion3d-measure/1.0.0'), at('lesion-measure/2.0.0'));
    expect(result.comparable).toBe(false);
    expect(result.changes.every((c) => c.reductionPercent === null)).toBe(true);
    expect(result.changes[0].missingReason).toContain('phiên bản đo khác nhau');
  });
});
