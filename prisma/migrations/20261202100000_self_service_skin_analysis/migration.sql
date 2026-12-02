-- Self-service AI skin analysis: a case owned by an account, with no patient or encounter.
-- No data is rewritten or dropped. BACK UP THE DATABASE BEFORE APPLYING.
ALTER TABLE "ai_skin_analysis_cases" ADD COLUMN "owner_user_id" UUID;
CREATE INDEX "ai_skin_analysis_cases_owner_user_id_generated_at_idx"
  ON "ai_skin_analysis_cases" ("owner_user_id", "generated_at");

-- Usage of an account without a patient profile is counted against the account.
ALTER TABLE "ai_usage_events" ADD COLUMN "owner_user_id" UUID;
ALTER TABLE "ai_usage_events" ALTER COLUMN "patient_id" DROP NOT NULL;
ALTER TABLE "ai_usage_events" ADD CONSTRAINT "ai_usage_events_subject_check"
  CHECK ("patient_id" IS NOT NULL OR "owner_user_id" IS NOT NULL);
CREATE INDEX "ai_usage_events_owner_user_id_status_reserved_at_idx"
  ON "ai_usage_events" ("owner_user_id", "status", "reserved_at");
