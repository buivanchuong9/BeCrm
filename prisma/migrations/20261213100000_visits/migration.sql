-- A booking waiting for approval already holds its slot.
ALTER TABLE "appointments" DROP CONSTRAINT "excl_appointment_doctor_slot";
ALTER TABLE "appointments" ADD CONSTRAINT "excl_appointment_doctor_slot"
  EXCLUDE USING gist ("doctor_id" WITH =, tstzrange("start_at", "end_at", '[)') WITH &&)
  WHERE ("status" IN ('pending', 'upcoming'));
ALTER TABLE "appointments" DROP CONSTRAINT "excl_appointment_patient_slot";
ALTER TABLE "appointments" ADD CONSTRAINT "excl_appointment_patient_slot"
  EXCLUDE USING gist ("patient_id" WITH =, tstzrange("start_at", "end_at", '[)') WITH &&)
  WHERE ("status" IN ('pending', 'upcoming'));

CREATE TABLE "clinic_rooms" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "organization_id" UUID NOT NULL,
  "clinic_location_id" UUID NOT NULL,
  "name" TEXT NOT NULL,
  "active" BOOLEAN NOT NULL DEFAULT true,
  CONSTRAINT "clinic_rooms_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "clinic_rooms_clinic_location_id_name_key" ON "clinic_rooms"("clinic_location_id", "name");

CREATE TABLE "room_shifts" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "room_id" UUID NOT NULL,
  "practitioner_id" UUID NOT NULL,
  "date" DATE NOT NULL,
  "shift" TEXT NOT NULL,
  CONSTRAINT "room_shifts_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "room_shifts_room_id_fkey" FOREIGN KEY ("room_id") REFERENCES "clinic_rooms"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "room_shifts_room_id_date_shift_key" ON "room_shifts"("room_id", "date", "shift");
CREATE UNIQUE INDEX "room_shifts_practitioner_id_date_shift_key" ON "room_shifts"("practitioner_id", "date", "shift");

CREATE TABLE "visits" (
  "appointment_id" UUID NOT NULL,
  "status" TEXT NOT NULL,
  "version" INTEGER NOT NULL DEFAULT 1,
  "queue_key" DOUBLE PRECISION,
  "late_minutes" INTEGER,
  "data" JSONB NOT NULL DEFAULT '{}',
  "updated_at" TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT "visits_pkey" PRIMARY KEY ("appointment_id"),
  CONSTRAINT "visits_appointment_id_fkey" FOREIGN KEY ("appointment_id") REFERENCES "appointments"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE TABLE "visit_attachments" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "appointment_id" UUID NOT NULL,
  "kind" TEXT NOT NULL,
  "file_name" TEXT NOT NULL,
  "mime" TEXT NOT NULL,
  "storage_key" TEXT NOT NULL,
  "uploaded_by" UUID NOT NULL,
  "uploaded_at" TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT "visit_attachments_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "visit_attachments_appointment_id_fkey" FOREIGN KEY ("appointment_id") REFERENCES "appointments"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "visit_attachments_appointment_id_idx" ON "visit_attachments"("appointment_id");

CREATE SEQUENCE "visit_sample_seq";
