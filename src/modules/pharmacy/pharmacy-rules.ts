/** Pharmacy decisions that need no database. */
import { UserRole } from '@prisma/client';
import { ForbiddenAppError } from '../../core/errors/app-error';
import { AuthenticatedPrincipal } from '../../core/security/auth.types';

export const PHARMACY_ROLES: UserRole[] = [
  'pharmacist',
  'medical_administrator',
  'super_administrator',
];

export const ORDER_STATUSES = ['new', 'confirmed', 'ready', 'completed', 'cancelled'] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];
export const ORDER_ACTIONS = ['confirm', 'ready', 'complete', 'cancel'] as const;
export type OrderAction = (typeof ORDER_ACTIONS)[number];
export const FULFILLMENTS = ['pickup', 'delivery'] as const;
export type PharmacyStatus = 'pending' | 'suggested' | 'sold';

export const ORDER_RULES: Record<OrderAction, { from: OrderStatus[]; to: OrderStatus }> = {
  confirm: { from: ['new'], to: 'confirmed' },
  ready: { from: ['confirmed'], to: 'ready' },
  complete: { from: ['ready'], to: 'completed' },
  cancel: { from: ['new', 'confirmed', 'ready'], to: 'cancelled' },
};

/** Stock is taken at confirmation, so these are the statuses that still hold it. */
export const HOLDS_STOCK: OrderStatus[] = ['confirmed', 'ready'];

export type OrderViewer = 'pharmacy' | 'owner' | 'other';

export function orderActions(status: OrderStatus, viewer: OrderViewer): OrderAction[] {
  if (viewer === 'other') return [];
  if (viewer === 'owner') return status === 'new' ? ['cancel'] : [];
  return ORDER_ACTIONS.filter((action) => ORDER_RULES[action].from.includes(status));
}

/** A sale is final; before it, the status says whether anything is suggested. */
export function pharmacyStatus(current: PharmacyStatus, suggestions: number): PharmacyStatus {
  if (current === 'sold') return 'sold';
  return suggestions ? 'suggested' : 'pending';
}

/**
 * The clinics whose pharmacy the caller works at; null means every clinic. Only the staff
 * portal carries these roles, so a patient session never passes.
 */
export function pharmacyScope(
  principal: AuthenticatedPrincipal,
  roles: UserRole[] = PHARMACY_ROLES,
): string[] | null {
  const held = principal.memberships.filter((m) => roles.includes(m.role));
  if (principal.portal !== 'admin' || !held.length) {
    throw new ForbiddenAppError('AUTH_FORBIDDEN', 'Bạn không được dùng chức năng nhà thuốc.');
  }
  return held.some((m) => m.role === 'super_administrator')
    ? null
    : [...new Set(held.map((m) => m.organizationId))];
}

export const clinicFilter = (clinics: string[] | null) =>
  clinics ? { organizationId: { in: clinics } } : {};

export const inScope = (clinics: string[] | null, organizationId: string) =>
  !clinics || clinics.includes(organizationId);
