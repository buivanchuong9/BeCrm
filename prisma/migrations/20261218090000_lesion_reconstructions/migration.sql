-- CreateEnum
CREATE TYPE "LesionReconstructionStatus" AS ENUM ('QUEUED', 'PROCESSING', 'COMPLETED', 'FAILED');

-- CreateTable
CREATE TABLE "lesion_reconstructions" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "observation_id" UUID NOT NULL,
    "patient_id" UUID NOT NULL,
    "source_asset_id" UUID NOT NULL,
    "mask_upload_id" UUID NOT NULL,
    "model_upload_id" UUID,
    "mask_checksum" TEXT NOT NULL,
    "pipeline_version" TEXT NOT NULL,
    "segmentation_method" TEXT NOT NULL,
    "mask_edited" BOOLEAN NOT NULL DEFAULT false,
    "status" "LesionReconstructionStatus" NOT NULL DEFAULT 'QUEUED',
    "requested_by_id" UUID NOT NULL,
    "requested_by_name_snapshot" TEXT NOT NULL,
    "metadata" JSONB,
    "quality" JSONB,
    "calibration" JSONB,
    "measurements" JSONB,
    "failure_reason" TEXT,
    "attempt_count" INTEGER NOT NULL DEFAULT 0,
    "timeout_at" TIMESTAMPTZ,
    "view_state" JSONB,
    "view_state_updated_at" TIMESTAMPTZ,
    "completed_at" TIMESTAMPTZ,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,

CONSTRAINT "lesion_reconstructions_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "lesion_reconstructions_observation_id_created_at_idx" ON "lesion_reconstructions"("observation_id", "created_at");

-- CreateIndex
CREATE INDEX "lesion_reconstructions_status_updated_at_idx" ON "lesion_reconstructions"("status", "updated_at");

-- CreateIndex
CREATE UNIQUE INDEX "lesion_reconstructions_source_asset_id_mask_checksum_pipeli_key" ON "lesion_reconstructions"("source_asset_id", "mask_checksum", "pipeline_version");

-- AddForeignKey
ALTER TABLE "lesion_reconstructions" ADD CONSTRAINT "lesion_reconstructions_observation_id_fkey" FOREIGN KEY ("observation_id") REFERENCES "lesion_observations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lesion_reconstructions" ADD CONSTRAINT "lesion_reconstructions_source_asset_id_fkey" FOREIGN KEY ("source_asset_id") REFERENCES "lesion_image_assets"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lesion_reconstructions" ADD CONSTRAINT "lesion_reconstructions_mask_upload_id_fkey" FOREIGN KEY ("mask_upload_id") REFERENCES "upload_objects"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lesion_reconstructions" ADD CONSTRAINT "lesion_reconstructions_model_upload_id_fkey" FOREIGN KEY ("model_upload_id") REFERENCES "upload_objects"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- The API reads flag defaults from this table; a deploy may not re-run the seed.
INSERT INTO "feature_flags" ("key", "description", "enabled_default", "created_at", "updated_at")
VALUES ('derma_timeline_3d_reconstruction', 'Research 2.5D lesion surface reconstruction and 3D viewer (estimated geometry).', true, now(), now())
ON CONFLICT ("key") DO NOTHING;
