-- Booking needs no approval. The enum values 'pending' and 'rejected' stay in the type, unused.
UPDATE "appointments" SET "status" = 'upcoming' WHERE "status" = 'pending';
UPDATE "appointments" SET "status" = 'cancelled' WHERE "status" = 'rejected';
UPDATE "visits" SET "status" = 'confirmed' WHERE "status" = 'pending_approval';
UPDATE "visits" SET "status" = 'cancelled' WHERE "status" = 'rejected';

-- The QR code is looked up by its hash and read back from its encrypted form.
ALTER TABLE "visits" ADD COLUMN "qr_hash" TEXT, ADD COLUMN "qr_enc" TEXT;
CREATE UNIQUE INDEX "visits_qr_hash_key" ON "visits"("qr_hash");
