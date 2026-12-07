-- AlterTable
ALTER TABLE "lab_tests" ADD COLUMN     "lab_order_id" UUID;

-- AlterTable
ALTER TABLE "lab_attachments" ADD COLUMN     "lab_order_id" UUID,
ALTER COLUMN "lab_test_id" DROP NOT NULL;

-- CreateTable
CREATE TABLE "lab_orders" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "appointment_id" UUID NOT NULL,
    "organization_id" UUID NOT NULL,
    "status" TEXT NOT NULL,
    "note" TEXT,
    "ordered_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "received_at" TIMESTAMPTZ,
    "received_by" TEXT,
    "processing_at" TIMESTAMPTZ,
    "processing_by" TEXT,
    "completed_at" TIMESTAMPTZ,
    "completed_by" TEXT,
    "version" INTEGER NOT NULL DEFAULT 1,

    CONSTRAINT "lab_orders_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "lab_orders_appointment_id_idx" ON "lab_orders"("appointment_id");

-- CreateIndex
CREATE INDEX "lab_orders_organization_id_status_idx" ON "lab_orders"("organization_id", "status");

-- CreateIndex
CREATE INDEX "lab_orders_organization_id_completed_at_idx" ON "lab_orders"("organization_id", "completed_at");

-- CreateIndex
CREATE INDEX "lab_tests_lab_order_id_idx" ON "lab_tests"("lab_order_id");

-- CreateIndex
CREATE INDEX "lab_attachments_lab_order_id_idx" ON "lab_attachments"("lab_order_id");

-- AddForeignKey
ALTER TABLE "lab_orders" ADD CONSTRAINT "lab_orders_appointment_id_fkey" FOREIGN KEY ("appointment_id") REFERENCES "appointments"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lab_tests" ADD CONSTRAINT "lab_tests_lab_order_id_fkey" FOREIGN KEY ("lab_order_id") REFERENCES "lab_orders"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lab_attachments" ADD CONSTRAINT "lab_attachments_lab_order_id_fkey" FOREIGN KEY ("lab_order_id") REFERENCES "lab_orders"("id") ON DELETE CASCADE ON UPDATE CASCADE;

