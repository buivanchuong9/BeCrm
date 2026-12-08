import { appointmentBlock, joinWindow } from './meeting-rules';

const startAt = new Date('2026-05-04T09:00:00Z');
const video = { mode: 'video', status: 'upcoming', startAt } as const;
const at = (minutes: number) => new Date(startAt.getTime() + minutes * 60_000);

describe('meeting rules', () => {
  it('opens 15 minutes before and closes 2 hours after the appointment', () => {
    expect(joinWindow(startAt)).toEqual({ opensAt: at(-15), closesAt: at(120) });
    expect(appointmentBlock(video, at(-16))).toBe('too_early');
    expect(appointmentBlock(video, at(-15))).toBeNull();
    expect(appointmentBlock(video, at(120))).toBeNull();
    expect(appointmentBlock(video, at(121))).toBe('too_late');
  });

  it('refuses a visit in person', () => {
    expect(appointmentBlock({ ...video, mode: 'in_person' }, startAt)).toBe('not_video');
  });

  it.each(['pending', 'rejected', 'done', 'cancelled', 'missed'] as const)(
    'refuses a %s appointment',
    (status) => {
      expect(appointmentBlock({ ...video, status }, startAt)).toBe('appointment_not_active');
    },
  );
});
