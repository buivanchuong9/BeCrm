-- Additive only: new nullable columns, no existing data touched.
ALTER TABLE "messages" ADD COLUMN "pinned_at" TIMESTAMPTZ;
ALTER TABLE "staff_group_messages" ADD COLUMN "pinned_at" TIMESTAMPTZ;
ALTER TABLE "staff_group_messages" ADD COLUMN "reply_to_id" UUID;
ALTER TABLE "staff_group_messages" ADD CONSTRAINT "staff_group_messages_reply_to_id_fkey"
  FOREIGN KEY ("reply_to_id") REFERENCES "staff_group_messages"("id") ON DELETE SET NULL ON UPDATE CASCADE;
