-- Pins are read on every poll; without this the whole conversation is scanned.
-- Prisma cannot express a partial index.
CREATE INDEX "messages_pinned_idx" ON "messages"("conversation_id", "pinned_at" DESC)
  WHERE "pinned_at" IS NOT NULL;
