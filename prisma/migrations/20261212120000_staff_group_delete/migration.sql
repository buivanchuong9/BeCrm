-- Deleting hides from every member; the rows are kept for review.
ALTER TABLE "staff_groups" ADD COLUMN "deleted_at" TIMESTAMPTZ;
ALTER TABLE "staff_group_messages" ADD COLUMN "deleted_at" TIMESTAMPTZ;

-- Deleted ids are read on every poll.
CREATE INDEX "staff_group_messages_deleted_idx" ON "staff_group_messages"("group_id") WHERE "deleted_at" IS NOT NULL;
