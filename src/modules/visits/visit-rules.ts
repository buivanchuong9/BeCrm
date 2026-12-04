import { UserRole } from '@prisma/client';
import { VisitAction } from './visits.dto';
import { VisitStatus } from './visit-flow';

/** Who the caller is for one appointment: roles in its clinic, or its own people. */
export type Actor = UserRole | 'own_patient' | 'own_doctor';

interface Rule {
  from: VisitStatus[];
  by: Actor[];
}

const DOCTOR: Actor[] = ['own_doctor'];

export const RULES: Record<VisitAction, Rule> = {
  approve: { from: ['pending_approval'], by: ['receptionist'] },
  reject: { from: ['pending_approval'], by: ['receptionist'] },
  cancel: {
    from: ['pending_approval', 'confirmed', 'waiting'],
    by: ['receptionist', 'own_patient'],
  },
  check_in: { from: ['confirmed'], by: ['receptionist'] },
  mark_no_show: { from: ['confirmed'], by: ['receptionist'] },
  call: { from: ['waiting', 'results_ready'], by: DOCTOR },
  save_preliminary: { from: ['in_exam'], by: DOCTOR },
  request_tests: { from: ['in_exam'], by: DOCTOR },
  collect_sample: { from: ['awaiting_sample'], by: ['nurse', 'lab_technician'] },
  reject_sample: { from: ['awaiting_results'], by: ['lab_technician'] },
  record_results: { from: ['awaiting_results'], by: ['lab_technician'] },
  submit_conclusion: { from: ['in_exam'], by: DOCTOR },
  return_to_exam: { from: ['awaiting_signature'], by: DOCTOR },
  sign_electronic: { from: ['awaiting_signature'], by: DOCTOR },
  confirm_paper_signature: { from: ['awaiting_signature'], by: DOCTOR },
  dispense: { from: ['awaiting_pharmacy'], by: ['pharmacist'] },
  close_without_purchase: { from: ['awaiting_pharmacy'], by: ['pharmacist', 'receptionist'] },
  add_addendum: { from: ['awaiting_pharmacy', 'closed'], by: DOCTOR },
};

export function allowedActions(status: VisitStatus, actors: Set<Actor>): VisitAction[] {
  return (Object.keys(RULES) as VisitAction[]).filter((action) => {
    const rule = RULES[action];
    if (!rule.from.includes(status) || !rule.by.some((who) => actors.has(who))) return false;
    // A patient may only cancel before check-in.
    return !(action === 'cancel' && status === 'waiting' && !actors.has('receptionist'));
  });
}
