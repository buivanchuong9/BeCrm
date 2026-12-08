-- Group video meetings (up to five people). Additive only: one enum value and four
-- columns with defaults or NULL, so existing one-to-one rows stay valid as they are.
--
-- Recovery:
--  1. Reverting the application is the normal rollback and needs no database change. First
--     set MEETINGS_ENABLED=false and let the running calls close: the previous release
--     cannot read participants whose role is 'clinician'.
--  2. Reversing the schema needs a new, reviewed forward migration that deletes the
--     'clinician' participants and drops the four columns. PostgreSQL cannot drop an enum
--     value; leaving 'clinician' behind unused is harmless.
--  3. A throwaway local database: drop it, create it again, run `prisma migrate deploy`.

ALTER TYPE "MeetingRole" ADD VALUE 'clinician';

ALTER TABLE "meetings"
    ADD COLUMN "retired_room_names" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];

ALTER TABLE "meeting_participants"
    ADD COLUMN "invited_by_user_id" UUID,
    ADD COLUMN "token_issued_at" TIMESTAMPTZ,
    ADD COLUMN "removed_at" TIMESTAMPTZ;
