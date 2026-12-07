/** Visit-to-visit change of lesion measurements. Pure, so the rules are testable. */

export interface StoredMeasurements {
  version?: string;
  pixel?: { length?: number; width?: number; area?: number } | null;
  physical?: { lengthMm?: number; widthMm?: number; areaCm2?: number } | null;
  reliability?: string;
}

export interface MeasurementChange {
  key: 'lengthMm' | 'widthMm' | 'areaCm2';
  unit: 'mm' | 'cm²';
  previous: number | null;
  current: number | null;
  /** (previous - current) / previous * 100. Positive means the value shrank. */
  reductionPercent: number | null;
  missingReason: string | null;
}

export interface MeasurementComparison {
  comparable: boolean;
  lowConfidence: boolean;
  changes: MeasurementChange[];
  notes: string[];
}

const METRICS = [
  { key: 'areaCm2', unit: 'cm²' },
  { key: 'lengthMm', unit: 'mm' },
  { key: 'widthMm', unit: 'mm' },
] as const;

const finite = (value: unknown): number | null =>
  typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : null;

export function reductionPercent(previous: number | null, current: number | null): number | null {
  if (finite(previous) === null || finite(current) === null || previous === 0) return null;
  return Math.round(((previous! - current!) / previous!) * 1000) / 10;
}

export function compareMeasurements(
  previous: StoredMeasurements | null,
  current: StoredMeasurements | null,
): MeasurementComparison {
  // Different algorithm versions define the numbers differently.
  const mismatched = Boolean(previous && current && previous.version !== current.version);
  const changes = METRICS.map(({ key, unit }): MeasurementChange => {
    const before = finite(previous?.physical?.[key]);
    const after = finite(current?.physical?.[key]);
    const change = mismatched ? null : reductionPercent(before, after);
    return {
      key,
      unit,
      previous: before,
      current: after,
      reductionPercent: change,
      missingReason:
        change !== null
          ? null
          : mismatched
            ? 'Hai mô hình dùng phiên bản đo khác nhau. Hãy dựng lại mô hình cũ để so sánh.'
            : before === null || after === null
              ? 'Cần thẻ đo trong ảnh của cả hai lần khám để so sánh theo đơn vị vật lý.'
              : 'Giá trị lần trước bằng 0 nên không tính được phần trăm thay đổi.',
    };
  });
  const comparable = changes.some((change) => change.reductionPercent !== null);
  const lowConfidence =
    comparable &&
    [previous?.reliability, current?.reliability].some((value) => value !== 'ESTIMATE');
  const notes = [
    'Số liệu là ước tính phục vụ nghiên cứu, không chứng minh tổn thương đã khỏi.',
    'Số đo theo điểm ảnh của hai lần chụp không so sánh được với nhau vì khoảng cách chụp khác nhau.',
    'Không chồng khớp hình học hai mô hình 3D: ảnh đơn không đủ để căn chỉnh đáng tin cậy.',
  ];
  if (lowConfidence) {
    notes.unshift('Ít nhất một lần đo có độ tin cậy thấp (thẻ đo nghiêng hoặc mask chạm mép ảnh).');
  }
  return { comparable, lowConfidence, changes, notes };
}
