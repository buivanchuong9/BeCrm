import { VisitStatus } from '../visits/visit-flow';

export const LAB_STATUSES = ['awaiting_sample', 'awaiting_result', 'resulted'] as const;
export type LabStatus = (typeof LAB_STATUSES)[number];

/** What a list can be filtered by: `rejected` is only a record of the day, see LabRejection. */
export const LAB_LIST_STATUSES = [...LAB_STATUSES, 'rejected'] as const;

export const LAB_FLAGS = ['normal', 'low', 'high', 'critical', 'positive', 'negative'] as const;
export type LabFlag = (typeof LAB_FLAGS)[number];

export type LabAction = 'collect' | 'reject' | 'record_result' | 'amend_result';

const ACTIONS_BY_STATUS: Record<LabStatus, LabAction[]> = {
  awaiting_sample: ['collect'],
  awaiting_result: ['record_result', 'reject'],
  resulted: ['amend_result'],
};

/** Actions open on a test; nobody can act on it unless they may write lab data. */
export const labActions = (status: LabStatus, canWrite: boolean): LabAction[] =>
  canWrite ? ACTIONS_BY_STATUS[status] : [];

/**
 * The visit status that follows from its tests. Only a visit that is waiting on the lab
 * moves: a sample still to take keeps or returns it to `awaiting_sample`, every sample
 * taken puts it at `awaiting_results`, every result in sends it back to the doctor.
 */
export function visitStatusAfterLabChange(current: VisitStatus, tests: LabStatus[]): VisitStatus {
  if (current !== 'awaiting_sample' && current !== 'awaiting_results') return current;
  if (tests.includes('awaiting_sample')) return 'awaiting_sample';
  if (tests.length > 0 && tests.every((status) => status === 'resulted')) return 'results_ready';
  return 'awaiting_results';
}
