-- PF-04: preserve seeker contact context through password recovery (not in email URLs).
ALTER TABLE identity_and_access.password_reset_token
  ADD COLUMN IF NOT EXISTS recovery_return_to text,
  ADD COLUMN IF NOT EXISTS recovery_action text,
  ADD COLUMN IF NOT EXISTS recovery_provider_profile_id uuid;