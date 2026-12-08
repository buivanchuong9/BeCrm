-- Calls started from a patient conversation or a staff group. Two new tables only.
-- Rollback: the previous release ignores them; no database change is needed.
CREATE TABLE "chat_calls" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "organization_id" UUID NOT NULL,
    "conversation_id" UUID,
    "group_id" UUID,
    "started_by" UUID NOT NULL,
    "provider_room_name" TEXT NOT NULL,
    "started_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "answered_at" TIMESTAMPTZ,
    "ended_at" TIMESTAMPTZ,
    "end_reason" TEXT,
    "declined_by" UUID[] NOT NULL DEFAULT ARRAY[]::UUID[],
    "room_closed_at" TIMESTAMPTZ,
    CONSTRAINT "chat_calls_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "chat_calls_one_origin" CHECK (num_nonnulls("conversation_id", "group_id") = 1)
);

CREATE TABLE "chat_call_participants" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "call_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "joined_at" TIMESTAMPTZ,
    "left_at" TIMESTAMPTZ,
    CONSTRAINT "chat_call_participants_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "chat_calls_provider_room_name_key" ON "chat_calls"("provider_room_name");
CREATE INDEX "chat_calls_ended_at_idx" ON "chat_calls"("ended_at");
CREATE UNIQUE INDEX "chat_call_participants_call_id_user_id_key" ON "chat_call_participants"("call_id", "user_id");
-- One running call per conversation and per group, also under concurrent starts.
CREATE UNIQUE INDEX "chat_calls_one_per_conversation" ON "chat_calls"("conversation_id") WHERE "ended_at" IS NULL;
CREATE UNIQUE INDEX "chat_calls_one_per_group" ON "chat_calls"("group_id") WHERE "ended_at" IS NULL;

ALTER TABLE "chat_calls" ADD CONSTRAINT "chat_calls_conversation_id_fkey"
    FOREIGN KEY ("conversation_id") REFERENCES "conversations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "chat_calls" ADD CONSTRAINT "chat_calls_group_id_fkey"
    FOREIGN KEY ("group_id") REFERENCES "staff_groups"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "chat_call_participants" ADD CONSTRAINT "chat_call_participants_call_id_fkey"
    FOREIGN KEY ("call_id") REFERENCES "chat_calls"("id") ON DELETE CASCADE ON UPDATE CASCADE;
