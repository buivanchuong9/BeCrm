import { Prisma } from '@prisma/client';
import { createHash, randomBytes } from 'crypto';
import { decryptMfaSecret, encryptMfaSecret } from '../identity/mfa/mfa-crypto.util';

/**
 * One random code per visit, carrying nothing about the patient. Found by its hash,
 * and kept encrypted because the patient must see the same code again.
 */
export const qrHash = (code: string) => createHash('sha256').update(code).digest('hex');

export async function visitQr(
  db: Prisma.TransactionClient,
  appointmentId: string,
  key: string,
): Promise<string> {
  const read = () =>
    db.visit.findUniqueOrThrow({ where: { appointmentId }, select: { qrEnc: true } });
  let { qrEnc } = await read();
  if (!qrEnc) {
    const code = `DHV1.${randomBytes(24).toString('base64url')}`;
    // Two readers at once keep the code that was written first.
    await db.visit.updateMany({
      where: { appointmentId, qrHash: null },
      data: { qrHash: qrHash(code), qrEnc: encryptMfaSecret(code, key) },
    });
    ({ qrEnc } = await read());
  }
  return decryptMfaSecret(qrEnc!, key);
}
