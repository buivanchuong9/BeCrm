-- Additive only: one authenticator code approves one role change.
ALTER TABLE "users" ADD COLUMN "mfa_last_step" INTEGER;
