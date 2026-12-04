-- Additive only: staff-only group chat.
CREATE TABLE "staff_groups" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "organization_id" UUID NOT NULL,
  "name" TEXT NOT NULL,
  "created_by" UUID NOT NULL,
  "last_seq" INTEGER NOT NULL DEFAULT 0,
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "staff_groups_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "staff_group_members" (
  "group_id" UUID NOT NULL,
  "user_id" UUID NOT NULL,
  "accepted_at" TIMESTAMPTZ,
  "invited_by" UUID NOT NULL,
  "last_read_seq" INTEGER NOT NULL DEFAULT 0,
  CONSTRAINT "staff_group_members_pkey" PRIMARY KEY ("group_id", "user_id")
);
CREATE INDEX "staff_group_members_user_id_idx" ON "staff_group_members"("user_id");

CREATE TABLE "staff_group_messages" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "group_id" UUID NOT NULL,
  "seq" INTEGER NOT NULL,
  "sender_id" UUID NOT NULL,
  "body" TEXT NOT NULL,
  "mention_ids" UUID[] NOT NULL DEFAULT ARRAY[]::UUID[],
  "client_message_id" UUID NOT NULL,
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "staff_group_messages_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "staff_group_messages_group_id_seq_key" ON "staff_group_messages"("group_id", "seq");
CREATE UNIQUE INDEX "staff_group_messages_group_id_client_message_id_key" ON "staff_group_messages"("group_id", "client_message_id");

ALTER TABLE "staff_group_members" ADD CONSTRAINT "staff_group_members_group_id_fkey"
  FOREIGN KEY ("group_id") REFERENCES "staff_groups"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "staff_group_messages" ADD CONSTRAINT "staff_group_messages_group_id_fkey"
  FOREIGN KEY ("group_id") REFERENCES "staff_groups"("id") ON DELETE CASCADE ON UPDATE CASCADE;
