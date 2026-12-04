-- Additive only: new nullable columns, no existing data touched.
ALTER TABLE "message_attachments" ADD COLUMN "file_name" TEXT;
ALTER TABLE "staff_group_messages" ADD COLUMN "file_name" TEXT;
ALTER TABLE "staff_group_messages" ADD COLUMN "file_mime" TEXT;
ALTER TABLE "staff_group_messages" ADD COLUMN "file_size" INTEGER;
ALTER TABLE "staff_group_messages" ADD COLUMN "file_key" TEXT;
