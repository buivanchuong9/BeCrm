-- Video meetings. Additive only: new types and tables, no change to any existing column.
--
-- Recovery, three different things:
--  1. Reverting the application: deploy the previous backend and leave the database as it is.
--     Old code ignores these objects. This is the normal rollback.
--  2. Reversing the schema (only if the feature is abandoned): write a new, reviewed forward
--     migration that drops "meeting_participants", "meetings" and the four "Meeting*" types.
--     It destroys call history. Never drop them by hand on a shared database: Prisma would
--     still consider this migration applied and would not create them again.
--  3. A throwaway local database: drop it, create it again, run `prisma migrate deploy`.

-- CreateEnum
CREATE TYPE "MeetingStatus" AS ENUM ('in_progress', 'completed', 'cancelled');

-- CreateEnum
CREATE TYPE "MeetingEndReason" AS ENUM (
    'host_ended',
    'max_duration',
    'appointment_changed',
    'appointment_completed',
    'access_revoked',
    'consent_withdrawn',
    'feature_disabled'
);

-- CreateEnum
CREATE TYPE "MeetingRole" AS ENUM ('host', 'patient');

-- CreateEnum
CREATE TYPE "MeetingParticipantState" AS ENUM ('authorized', 'joined', 'left');

-- CreateTable
CREATE TABLE "meetings" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID NOT NULL,
    "clinic_location_id" UUID NOT NULL,
    "appointment_id" UUID NOT NULL,
    "host_user_id" UUID NOT NULL,
    "status" "MeetingStatus" NOT NULL DEFAULT 'in_progress',
    "provider_room_name" TEXT NOT NULL,
    "started_at" TIMESTAMPTZ NOT NULL,
    "expires_at" TIMESTAMPTZ NOT NULL,
    "ended_at" TIMESTAMPTZ,
    "end_reason" "MeetingEndReason",
    "room_closed_at" TIMESTAMPTZ,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,

CONSTRAINT "meetings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "meeting_participants" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "meeting_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "role" "MeetingRole" NOT NULL,
    "state" "MeetingParticipantState" NOT NULL DEFAULT 'authorized',
    "provider_session_id" TEXT,
    "last_event_at" TIMESTAMPTZ,
    "first_joined_at" TIMESTAMPTZ,
    "last_left_at" TIMESTAMPTZ,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,

CONSTRAINT "meeting_participants_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "meetings_provider_room_name_key" ON "meetings"("provider_room_name");

-- CreateIndex
CREATE INDEX "meetings_appointment_id_started_at_idx" ON "meetings"("appointment_id", "started_at");

-- CreateIndex
CREATE INDEX "meetings_status_idx" ON "meetings"("status");

-- CreateIndex
CREATE UNIQUE INDEX "meeting_participants_meeting_id_user_id_key" ON "meeting_participants"("meeting_id", "user_id");

-- AddForeignKey
ALTER TABLE "meetings" ADD CONSTRAINT "meetings_appointment_id_fkey" FOREIGN KEY ("appointment_id") REFERENCES "appointments"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "meeting_participants" ADD CONSTRAINT "meeting_participants_meeting_id_fkey" FOREIGN KEY ("meeting_id") REFERENCES "meetings"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- One active call per appointment, also under concurrent starts.
CREATE UNIQUE INDEX "meetings_one_active_per_appointment" ON "meetings"("appointment_id") WHERE "status" = 'in_progress';
