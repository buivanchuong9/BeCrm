import { Prisma } from '@prisma/client';

type Tx = Prisma.TransactionClient;

export async function notifyPatient(
  tx: Tx,
  patient: { id: string; userId: string | null },
  event: string,
  message: string,
) {
  if (!patient.userId) return;
  await tx.notification.create({
    data: {
      event,
      recipientId: patient.userId,
      recipientRole: 'patient',
      channel: 'in_app',
      message,
      relatedPatientId: patient.id,
    },
  });
}

export async function notifyPharmacists(
  tx: Tx,
  organizationId: string,
  patientId: string,
  event: string,
  message: string,
) {
  const pharmacists = await tx.userMembership.findMany({
    where: { organizationId, role: 'pharmacist', status: 'active' },
    select: { userId: true },
    distinct: ['userId'],
  });
  await tx.notification.createMany({
    data: pharmacists.map(({ userId }) => ({
      event,
      recipientId: userId,
      recipientRole: 'pharmacist',
      channel: 'in_app',
      message,
      relatedPatientId: patientId,
    })),
  });
}
