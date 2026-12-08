-- Free AI analysis credits granted by a super administrator for one calendar month.
CREATE TABLE "ai_credit_grants" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "user_id" UUID NOT NULL,
    "credits" INTEGER NOT NULL CHECK ("credits" > 0),
    "granted_by" UUID NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ai_credit_grants_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "ai_credit_grants_user_id_created_at_idx" ON "ai_credit_grants"("user_id", "created_at");
