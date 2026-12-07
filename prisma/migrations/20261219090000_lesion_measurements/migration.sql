-- CreateTable
CREATE TABLE "lesion_measurements" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "observation_id" UUID NOT NULL,
    "patient_id" UUID NOT NULL,
    "source_asset_id" UUID NOT NULL,
    "mask_upload_id" UUID NOT NULL,
    "mask_checksum" TEXT NOT NULL,
    "revision" INTEGER NOT NULL,
    "segmentation_method" TEXT NOT NULL,
    "mask_edited" BOOLEAN NOT NULL DEFAULT false,
    "card_size_confirmed" BOOLEAN NOT NULL DEFAULT false,
    "algorithm_version" TEXT NOT NULL,
    "calibration" JSONB NOT NULL,
    "quality" JSONB NOT NULL,
    "measurements" JSONB NOT NULL,
    "created_by_id" UUID NOT NULL,
    "created_by_name_snapshot" TEXT NOT NULL,
    "created_by_role" TEXT NOT NULL,
    "confirmed_by_id" UUID,
    "confirmed_by_name_snapshot" TEXT,
    "confirmed_at" TIMESTAMPTZ,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "lesion_measurements_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "lesion_measurements_observation_id_revision_key" ON "lesion_measurements"("observation_id", "revision");

-- AddForeignKey
ALTER TABLE "lesion_measurements" ADD CONSTRAINT "lesion_measurements_observation_id_fkey" FOREIGN KEY ("observation_id") REFERENCES "lesion_observations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lesion_measurements" ADD CONSTRAINT "lesion_measurements_source_asset_id_fkey" FOREIGN KEY ("source_asset_id") REFERENCES "lesion_image_assets"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lesion_measurements" ADD CONSTRAINT "lesion_measurements_mask_upload_id_fkey" FOREIGN KEY ("mask_upload_id") REFERENCES "upload_objects"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- A stored measurement is clinical evidence: a correction is a new revision.
-- The only permitted change is a doctor's confirmation, once.
CREATE OR REPLACE FUNCTION protect_lesion_measurement()
RETURNS trigger AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'lesion_measurements is append-only: DELETE is not permitted'
      USING ERRCODE = '55000';
  END IF;
  IF OLD."confirmed_at" IS NOT NULL
     OR (to_jsonb(NEW) - 'confirmed_by_id' - 'confirmed_by_name_snapshot' - 'confirmed_at')
        IS DISTINCT FROM
        (to_jsonb(OLD) - 'confirmed_by_id' - 'confirmed_by_name_snapshot' - 'confirmed_at') THEN
    RAISE EXCEPTION 'lesion_measurements is append-only: only a first confirmation is permitted'
      USING ERRCODE = '55000';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER "lesion_measurements_append_only"
  BEFORE UPDATE OR DELETE ON "lesion_measurements"
  FOR EACH ROW EXECUTE FUNCTION protect_lesion_measurement();
