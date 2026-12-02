import { SetMetadata } from '@nestjs/common';

export const CLINICAL_WRITE_KEY = 'clinicalWrite';

/**
 * Marks a controller (or a single handler) whose state-changing routes author
 * clinical data. ClinicalWriteGuard refuses those routes to a principal that
 * only holds platform administration (super_administrator), who may read
 * clinical data through audited break-glass but never writes it. Reads on a
 * marked controller are unaffected.
 */
export const ClinicalWrite = () => SetMetadata(CLINICAL_WRITE_KEY, true);
