import { SetMetadata } from '@nestjs/common';

export const CLOSED_TO_PHARMACY_KEY = 'closedToPharmacy';

/**
 * Marks a controller that shows clinical records or work queues without writing them, so
 * `@ClinicalWrite()` does not cover it. PharmacyBoundaryGuard refuses both kinds to a
 * pharmacist: the pharmacy sees a visit through `/pharmacy/*` only.
 */
export const ClosedToPharmacy = () => SetMetadata(CLOSED_TO_PHARMACY_KEY, true);
