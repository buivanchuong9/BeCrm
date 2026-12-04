-- Additive only: group roles, bans and one-to-one staff conversations.
ALTER TABLE "staff_groups" ADD COLUMN "direct_key" TEXT;
CREATE UNIQUE INDEX "staff_groups_direct_key_key" ON "staff_groups"("direct_key");

ALTER TABLE "staff_group_members" ADD COLUMN "role" TEXT NOT NULL DEFAULT 'member';
-- The creator owns the group; if the creator has left, another joined member does.
UPDATE "staff_group_members" m SET "role" = 'owner'
FROM (
  SELECT DISTINCT ON (x."group_id") x."group_id", x."user_id"
  FROM "staff_group_members" x
  JOIN "staff_groups" g ON g."id" = x."group_id"
  WHERE x."accepted_at" IS NOT NULL
  ORDER BY x."group_id", (x."user_id" = g."created_by") DESC, x."accepted_at"
) o
WHERE m."group_id" = o."group_id" AND m."user_id" = o."user_id";

CREATE TABLE "staff_group_bans" (
  "group_id" UUID NOT NULL,
  "user_id" UUID NOT NULL,
  "banned_by" UUID NOT NULL,
  CONSTRAINT "staff_group_bans_pkey" PRIMARY KEY ("group_id", "user_id")
);
ALTER TABLE "staff_group_bans" ADD CONSTRAINT "staff_group_bans_group_id_fkey"
  FOREIGN KEY ("group_id") REFERENCES "staff_groups"("id") ON DELETE CASCADE ON UPDATE CASCADE;
