CREATE TABLE "lab_tests" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "seq" SERIAL NOT NULL,
  "appointment_id" UUID NOT NULL,
  "organization_id" UUID NOT NULL,
  "name" TEXT NOT NULL,
  "status" TEXT NOT NULL,
  "sample_code" TEXT,
  "order_note" TEXT,
  "urgent" BOOLEAN NOT NULL DEFAULT false,
  "ordered_at" TIMESTAMPTZ NOT NULL DEFAULT now(),
  "collected_at" TIMESTAMPTZ,
  "collected_by" TEXT,
  "resulted_at" TIMESTAMPTZ,
  "resulted_by" TEXT,
  "rejected_reason" TEXT,
  "version" INTEGER NOT NULL DEFAULT 1,
  CONSTRAINT "lab_tests_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "lab_tests_appointment_id_fkey" FOREIGN KEY ("appointment_id") REFERENCES "appointments"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "lab_tests_sample_code_key" ON "lab_tests"("sample_code");
CREATE INDEX "lab_tests_appointment_id_idx" ON "lab_tests"("appointment_id");
CREATE INDEX "lab_tests_organization_id_status_idx" ON "lab_tests"("organization_id", "status");

CREATE TABLE "lab_results" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "lab_test_id" UUID NOT NULL,
  "revision" INTEGER NOT NULL,
  "value" TEXT NOT NULL,
  "unit" TEXT,
  "reference_range" TEXT,
  "flag" TEXT,
  "note" TEXT,
  "attachment_ids" UUID[] NOT NULL DEFAULT ARRAY[]::UUID[],
  "amend_reason" TEXT,
  "created_by_id" UUID,
  "created_by" TEXT NOT NULL,
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT "lab_results_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "lab_results_lab_test_id_fkey" FOREIGN KEY ("lab_test_id") REFERENCES "lab_tests"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "lab_results_lab_test_id_revision_key" ON "lab_results"("lab_test_id", "revision");

CREATE TABLE "lab_rejections" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "lab_test_id" UUID NOT NULL,
  "organization_id" UUID NOT NULL,
  "sample_code" TEXT NOT NULL,
  "reason" TEXT NOT NULL,
  "rejected_by" TEXT NOT NULL,
  "rejected_at" TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT "lab_rejections_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "lab_rejections_lab_test_id_fkey" FOREIGN KEY ("lab_test_id") REFERENCES "lab_tests"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "lab_rejections_organization_id_rejected_at_idx" ON "lab_rejections"("organization_id", "rejected_at");
CREATE INDEX "lab_rejections_lab_test_id_idx" ON "lab_rejections"("lab_test_id");

CREATE TABLE "lab_attachments" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "lab_test_id" UUID NOT NULL,
  "file_name" TEXT NOT NULL,
  "mime" TEXT NOT NULL,
  "storage_key" TEXT NOT NULL,
  "uploaded_by" UUID NOT NULL,
  "uploaded_at" TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT "lab_attachments_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "lab_attachments_lab_test_id_fkey" FOREIGN KEY ("lab_test_id") REFERENCES "lab_tests"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "lab_attachments_lab_test_id_idx" ON "lab_attachments"("lab_test_id");
CREATE INDEX "lab_attachments_uploaded_at_idx" ON "lab_attachments"("uploaded_at");

-- Tests used to live in the visit's JSON. Move them into the new tables, keeping their ids.
-- A test without a result is waiting for a sample while the visit is, else for its result.
INSERT INTO "lab_tests" ("id", "appointment_id", "organization_id", "name", "status", "sample_code",
                         "ordered_at", "collected_at", "collected_by", "resulted_at", "resulted_by", "rejected_reason")
SELECT (t.item ->> 'id')::uuid, v."appointment_id", a."organization_id", t.item ->> 'name',
       CASE WHEN t.item ->> 'result' IS NOT NULL THEN 'resulted'
            WHEN v."status" = 'awaiting_sample' THEN 'awaiting_sample'
            ELSE 'awaiting_result' END,
       CASE WHEN t.item ->> 'result' IS NULL AND v."status" = 'awaiting_sample' THEN NULL
            ELSE t.item ->> 'sampleCode' END,
       v."updated_at",
       CASE WHEN t.item ->> 'result' IS NOT NULL OR v."status" <> 'awaiting_sample' THEN v."updated_at" END,
       CASE WHEN t.item ->> 'result' IS NOT NULL OR v."status" <> 'awaiting_sample' THEN 'Hệ thống' END,
       CASE WHEN t.item ->> 'result' IS NOT NULL THEN v."updated_at" END,
       CASE WHEN t.item ->> 'result' IS NOT NULL THEN 'Hệ thống' END,
       t.item ->> 'rejectedReason'
FROM "visits" v
JOIN "appointments" a ON a."id" = v."appointment_id"
CROSS JOIN LATERAL jsonb_array_elements(v."data" -> 'tests') AS t(item)
WHERE jsonb_typeof(v."data" -> 'tests') = 'array';

INSERT INTO "lab_results" ("lab_test_id", "revision", "value", "created_by", "created_at")
SELECT "id", 1, "result_value", 'Hệ thống', "resulted_at"
FROM (
  SELECT lt."id", lt."resulted_at", t.item ->> 'result' AS "result_value"
  FROM "lab_tests" lt
  JOIN "visits" v ON v."appointment_id" = lt."appointment_id"
  CROSS JOIN LATERAL jsonb_array_elements(v."data" -> 'tests') AS t(item)
  WHERE (t.item ->> 'id')::uuid = lt."id" AND lt."status" = 'resulted'
) moved;

UPDATE "visits" SET "data" = "data" - 'tests' WHERE "data" ? 'tests';
