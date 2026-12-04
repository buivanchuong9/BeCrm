-- Deleting a conversation hides it from one side only; nothing is removed.
ALTER TABLE "conversations"
  ADD COLUMN "patient_cleared_seq" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN "patient_hidden" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "clinic_cleared_seq" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN "clinic_hidden" BOOLEAN NOT NULL DEFAULT false;

ALTER TABLE "conversations" ADD CONSTRAINT "conversations_appointment_id_fkey"
  FOREIGN KEY ("appointment_id") REFERENCES "appointments"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Deleted ids are read on every poll.
CREATE INDEX "messages_deleted_idx" ON "messages"("conversation_id") WHERE "deleted_at" IS NOT NULL;

-- The appointment's doctor answers its conversation.
UPDATE "conversations" c SET "assigned_staff_id" = a."doctor_id"
  FROM "appointments" a
  WHERE a."id" = c."appointment_id" AND c."assigned_staff_id" IS NULL;

-- A change of doctor moves the conversation too, whichever code path makes it.
CREATE FUNCTION "chat_follow_appointment_doctor"() RETURNS trigger AS $$
BEGIN
  UPDATE "conversations" SET "assigned_staff_id" = NEW."doctor_id" WHERE "appointment_id" = NEW."id";
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER "appointments_chat_follow_doctor"
  AFTER UPDATE OF "doctor_id" ON "appointments"
  FOR EACH ROW WHEN (OLD."doctor_id" IS DISTINCT FROM NEW."doctor_id")
  EXECUTE FUNCTION "chat_follow_appointment_doctor"();
