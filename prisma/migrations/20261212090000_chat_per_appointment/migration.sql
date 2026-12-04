-- One conversation per appointment, plus one general conversation per patient and clinic.

-- Until now appointment_id was only context captured at creation: those rows are
-- general conversations.
UPDATE "conversations" SET "appointment_id" = NULL;

DROP INDEX "conversations_patient_id_organization_id_key";

CREATE UNIQUE INDEX "conversations_appointment_id_key" ON "conversations"("appointment_id");

CREATE INDEX "conversations_patient_id_organization_id_idx" ON "conversations"("patient_id", "organization_id");

-- Prisma cannot express a partial index.
CREATE UNIQUE INDEX "conversations_general_key" ON "conversations"("patient_id", "organization_id")
  WHERE "appointment_id" IS NULL;
