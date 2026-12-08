-- Signing now ends the visit: nothing waits for the pharmacy any more.

-- The appointments of visits that were still waiting are done.
INSERT INTO "appointment_history"
  ("appointment_id", "action", "from_status", "to_status", "starts_at", "ends_at")
SELECT a."id", 'visit.closed', a."status", 'done', a."start_at", a."end_at"
FROM "appointments" a
JOIN "visits" v ON v."appointment_id" = a."id"
WHERE v."status" = 'awaiting_pharmacy' AND a."status" = 'upcoming';

UPDATE "appointments" a
SET "status" = 'done', "version" = a."version" + 1, "updated_at" = now()
FROM "visits" v
WHERE v."appointment_id" = a."id" AND v."status" = 'awaiting_pharmacy' AND a."status" = 'upcoming';

UPDATE "visits"
SET "status" = 'closed', "version" = "version" + 1, "updated_at" = now()
WHERE "status" = 'awaiting_pharmacy';

-- In the history, "waiting for the pharmacy" becomes "closed" at the time of signing, and
-- the later "closed" entry written by dispensing is dropped so the step is not shown twice.
WITH entries AS (
  SELECT v."appointment_id", e.ord,
         CASE WHEN e.item->>'status' = 'awaiting_pharmacy'
              THEN jsonb_set(e.item, '{status}', '"closed"') ELSE e.item END AS item
  FROM "visits" v
  CROSS JOIN LATERAL jsonb_array_elements(v."data"->'history') WITH ORDINALITY AS e(item, ord)
  WHERE v."data"->'history' @> '[{"status": "awaiting_pharmacy"}]'
), marked AS (
  SELECT *, lag(item->>'status') OVER (PARTITION BY "appointment_id" ORDER BY ord) AS previous
  FROM entries
), rebuilt AS (
  SELECT "appointment_id", jsonb_agg(item ORDER BY ord) AS history
  FROM marked
  WHERE NOT (item->>'status' = 'closed' AND previous IS NOT DISTINCT FROM 'closed')
  GROUP BY "appointment_id"
)
UPDATE "visits" v
SET "data" = jsonb_set(v."data", '{history}', r.history)
FROM rebuilt r
WHERE r."appointment_id" = v."appointment_id";

-- Visits signed before the pharmacy existed appear in its list too.
INSERT INTO "visit_pharmacy" ("appointment_id", "organization_id", "status", "signed_at")
SELECT a."id", a."organization_id", 'pending', (v."data"->'signature'->>'signedAt')::timestamptz
FROM "visits" v
JOIN "appointments" a ON a."id" = v."appointment_id"
WHERE v."data"->'signature'->>'signedAt' IS NOT NULL AND v."status" = 'closed'
ON CONFLICT ("appointment_id") DO NOTHING;

-- A pharmacist works with the pharmacy screens only.
DELETE FROM "role_permissions"
WHERE "role" = 'pharmacist' AND "permission_code" IN (
  'module.dashboard.view', 'module.journey.access', 'module.records.access',
  'module.ai_analysis.access', 'module.work_queue.access', 'module.prescriptions.access',
  'queue.view', 'workflow_task.execute'
);

INSERT INTO "role_permissions" ("role", "permission_code")
SELECT 'pharmacist'::"UserRole", p."code" FROM "permissions" p
WHERE p."code" IN ('module.profile.access', 'module.settings.access', 'module.support.access')
  -- An empty matrix is left for `db:seed`, which initializes only when nothing is there.
  AND EXISTS (SELECT 1 FROM "role_permissions")
ON CONFLICT DO NOTHING;
