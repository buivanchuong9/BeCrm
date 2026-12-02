-- Additive only: records which portal ('user' | 'admin') a refresh session was
-- issued for. Existing rows keep NULL and are treated as expired by the
-- application, so every user signs in again once after this is deployed.
ALTER TABLE "refresh_sessions" ADD COLUMN "portal" TEXT;

ALTER TABLE "refresh_sessions"
  ADD CONSTRAINT "refresh_sessions_portal_check"
  CHECK ("portal" IS NULL OR "portal" IN ('user', 'admin'));
