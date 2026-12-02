import { OmitType } from '@nestjs/swagger';
import { AnalyzeSkinCaseRequest } from './analyze-skin-case.dto';

/** Deliberately has no patient, encounter or owner field: the owner is the token's user,
 * and the global whitelist pipe rejects any such field in the body. */
export class SelfSkinAnalysisRequest extends OmitType(AnalyzeSkinCaseRequest, [
  'patientId',
  'encounterId',
] as const) {}
