/** Longitudinal comparison of calibrated 2D measurements. Pure, so the rules are testable. */
import { reductionPercent } from '../reconstruction/measurement-comparison';

export const SERIES_METRICS = [
  { key: 'areaCm2', unit: 'cm²' },
  { key: 'lengthMm', unit: 'mm' },
  { key: 'widthMm', unit: 'mm' },
  { key: 'perimeterMm', unit: 'mm' },
] as const;

export type SeriesMetricKey = (typeof SERIES_METRICS)[number]['key'];

export interface SeriesMeasurement {
  algorithmVersion: string;
  measurements: {
    physical?: Partial<Record<SeriesMetricKey, number>> | null;
    uncertainty?: Partial<Record<SeriesMetricKey, number>> | null;
    reliability?: string;
  };
  confirmedAt: Date | string | null;
  revision: number;
}

export interface SeriesChange {
  key: SeriesMetricKey;
  unit: 'mm' | 'cm²';
  baseline: number | null;
  current: number | null;
  /** baseline - current: positive means the value shrank. */
  absoluteChange: number | null;
  /** (baseline - current) / baseline * 100. */
  reductionPercent: number | null;
  /** The change is no larger than the card-detection error of the two photos. */
  withinUncertainty: boolean | null;
  missingReason: string | null;
}

export interface SeriesComparison {
  comparable: boolean;
  reason: string | null;
  lowConfidence: boolean;
  unconfirmed: boolean;
  changes: SeriesChange[];
}

/** The measurement a visit is judged by: a doctor's confirmed one outranks a newer draft. */
export function acceptedMeasurement<T extends SeriesMeasurement>(revisions: T[]): T | null {
  const ordered = [...revisions].sort((a, b) => b.revision - a.revision);
  return ordered.find((item) => item.confirmedAt) ?? ordered[0] ?? null;
}

const finite = (value: unknown): number | null =>
  typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : null;

const round = (value: number) => Math.round(value * 1000) / 1000;

function blocked(baseline: SeriesMeasurement | null, current: SeriesMeasurement | null) {
  if (!baseline) return 'Chưa có mốc ban đầu với số đo theo cm².';
  if (!current) return 'Lần khám này chưa được đo.';
  if (!current.measurements.physical) {
    return 'Lần khám này không có số đo theo cm² (thiếu thẻ đo hợp lệ), không so sánh được.';
  }
  if (!baseline.measurements.physical) {
    return 'Mốc ban đầu không có số đo theo cm², không so sánh được.';
  }
  if (baseline.algorithmVersion !== current.algorithmVersion) {
    return 'Hai lần đo dùng phiên bản thuật toán khác nhau. Hãy đo lại để so sánh.';
  }
  return null;
}

export function compareToBaseline(
  baseline: SeriesMeasurement | null,
  current: SeriesMeasurement | null,
): SeriesComparison {
  const reason = blocked(baseline, current);
  const changes = SERIES_METRICS.map(({ key, unit }): SeriesChange => {
    const before = finite(baseline?.measurements.physical?.[key]);
    const after = finite(current?.measurements.physical?.[key]);
    const comparable = !reason && before !== null && after !== null;
    const absolute = comparable ? round(before - after) : null;
    const errors = [baseline, current].map((item) => finite(item?.measurements.uncertainty?.[key]));
    return {
      key,
      unit,
      baseline: before,
      current: after,
      absoluteChange: absolute,
      reductionPercent: comparable ? reductionPercent(before, after) : null,
      withinUncertainty:
        absolute !== null && errors[0] !== null && errors[1] !== null
          ? Math.abs(absolute) <= Math.hypot(errors[0], errors[1])
          : null,
      missingReason:
        reason ??
        (before === null || after === null
          ? 'Thiếu số đo ở một trong hai lần.'
          : before === 0
            ? 'Giá trị ban đầu bằng 0 nên không tính được phần trăm.'
            : null),
    };
  });
  return {
    comparable: !reason,
    reason,
    lowConfidence:
      !reason && [baseline, current].some((item) => item?.measurements.reliability !== 'ESTIMATE'),
    unconfirmed: !reason && [baseline, current].some((item) => !item?.confirmedAt),
    changes,
  };
}

export const SERIES_NOTES = [
  'Diện tích giảm trên ảnh không chứng minh tổn thương đã khỏi; kết luận lâm sàng thuộc về bác sĩ.',
  'Số đo là diện tích chiếu 2D của vùng nhìn thấy, không phải diện tích bề mặt cong của da.',
  'Số đo theo điểm ảnh không so sánh được giữa hai lần chụp vì khoảng cách chụp khác nhau.',
];

export interface SeriesVisit<T extends SeriesMeasurement> {
  observationId: string;
  capturedAt: Date;
  revisions: T[];
}

/** Visits in time order, each compared with one baseline visit. */
export function buildSeries<T extends SeriesMeasurement>(
  visits: SeriesVisit<T>[],
  requestedBaselineId?: string,
) {
  const ordered = [...visits].sort((a, b) => a.capturedAt.getTime() - b.capturedAt.getTime());
  const accepted = ordered.map((visit) => acceptedMeasurement(visit.revisions));
  const requested = ordered.findIndex((visit) => visit.observationId === requestedBaselineId);
  const index =
    requested >= 0 ? requested : accepted.findIndex((item) => item?.measurements.physical);
  const baseline = index >= 0 ? accepted[index] : null;
  return {
    baselineObservationId: index >= 0 ? ordered[index].observationId : null,
    visits: ordered.map((visit, position) => ({
      ...visit,
      accepted: accepted[position],
      // The baseline itself and visits before it have nothing to be compared with.
      comparison:
        index >= 0 && position <= index ? null : compareToBaseline(baseline, accepted[position]),
    })),
  };
}
