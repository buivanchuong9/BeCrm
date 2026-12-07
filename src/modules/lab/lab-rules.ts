import { VisitStatus } from '../visits/visit-flow';

/** Status of one test. The lab works on orders; tests carry the sample and the result. */
export const LAB_STATUSES = ['awaiting_sample', 'awaiting_result', 'resulted'] as const;
export type LabStatus = (typeof LAB_STATUSES)[number];

export const LAB_ORDER_STATUSES = ['pending', 'received', 'processing', 'completed'] as const;
export type LabOrderStatus = (typeof LAB_ORDER_STATUSES)[number];

export const LAB_ORDER_ACTIONS = ['receive', 'start_processing', 'return_results'] as const;
export type LabOrderAction = (typeof LAB_ORDER_ACTIONS)[number];

export const LAB_FLAGS = ['normal', 'low', 'high', 'critical', 'positive', 'negative'] as const;
export type LabFlag = (typeof LAB_FLAGS)[number];

const ACTION_BY_STATUS: Record<LabOrderStatus, LabOrderAction[]> = {
  pending: ['receive'],
  received: ['start_processing'],
  processing: ['return_results'],
  completed: [],
};

/** Actions open on an order; nobody can act on it unless they may write lab data. */
export const labOrderActions = (status: LabOrderStatus, canWrite: boolean): LabOrderAction[] =>
  canWrite ? ACTION_BY_STATUS[status] : [];

/**
 * The status an order should have given its tests, for changes made through the older
 * visit actions: a sample to take puts it back to pending, every sample taken makes it
 * received, every result in completes it. A processing order stays so while its samples hold.
 */
export function orderStatusFromTests(current: LabOrderStatus, tests: LabStatus[]): LabOrderStatus {
  if (current === 'completed') return current;
  if (tests.length > 0 && tests.every((status) => status === 'resulted')) return 'completed';
  if (tests.includes('awaiting_sample')) return 'pending';
  return current === 'processing' ? 'processing' : 'received';
}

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
