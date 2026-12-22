-- A pending verification case must carry identity documents; admins cannot review
-- a case without them. NOT VALID skips legacy rows (the queue query filters those).
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'verification_case_pending_has_docs'
  ) THEN
    ALTER TABLE trust_and_safety.verification_case
      ADD CONSTRAINT verification_case_pending_has_docs
      CHECK (status <> 'pending' OR cardinality(doc_photo_ids) > 0) NOT VALID;
  END IF;
END $$;
