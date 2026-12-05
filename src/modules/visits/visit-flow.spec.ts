import { checkInPeriod, effectiveStatus, isCheckInDay, queueKey } from './visit-flow';
import { allowedActions } from './visit-rules';

describe('room queue', () => {
  const waiting = [10, 20, 30, 40, 50, 60, 70, 80];
  const order = (own: number, late: number) => {
    const key = queueKey(waiting, own, late);
    return waiting.filter((k) => k < key).length;
  };

  it('keeps the appointment order when less than ten minutes late', () => {
    expect(order(15, 9)).toBe(1);
  });

  it('moves a late patient back five places', () => {
    expect(order(15, 10)).toBe(6);
  });

  it('sends them to the end when fewer than five are behind', () => {
    expect(order(45, 30)).toBe(8);
    expect(order(35, 30)).toBe(8);
  });

  it('leaves the last one where they are', () => {
    expect(queueKey(waiting, 95, 60)).toBe(95);
    expect(queueKey([], 95, 60)).toBe(95);
  });
});

describe('visit status', () => {
  it('follows an appointment changed by an older API', () => {
    expect(effectiveStatus('cancelled', 'waiting')).toBe('cancelled');
    expect(effectiveStatus('upcoming', null)).toBe('confirmed');
    expect(effectiveStatus('upcoming', 'in_exam')).toBe('in_exam');
  });

  it('lets a patient cancel before check-in only', () => {
    expect(allowedActions('confirmed', new Set(['own_patient']))).toEqual(['cancel']);
    expect(allowedActions('waiting', new Set(['own_patient']))).toEqual([]);
    expect(allowedActions('waiting', new Set(['receptionist']))).toEqual(['cancel']);
  });
});

describe('check-in day', () => {
  const startAt = new Date('2026-12-10T14:00:00+07:00');

  it('allows any hour of the appointment day in Vietnam, and no other day', () => {
    expect(isCheckInDay(startAt, new Date('2026-12-10T00:00:00+07:00'))).toBe(true);
    expect(isCheckInDay(startAt, new Date('2026-12-10T23:59:00+07:00'))).toBe(true);
    expect(isCheckInDay(startAt, new Date('2026-12-09T23:59:00+07:00'))).toBe(false);
    expect(checkInPeriod(startAt)).toEqual({
      validFrom: new Date('2026-12-10T00:00:00+07:00'),
      expiresAt: new Date('2026-12-10T23:59:59.999+07:00'),
    });
  });
});
