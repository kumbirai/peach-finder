-- Privileges for the application role, applied after every schema object exists.
-- Default privileges cover tables added by later migrations, so a new table can never be
-- left unreadable by the app.

GRANT CONNECT ON DATABASE peach_finder TO peach_app;

DO $$
DECLARE
  module_schema text;
BEGIN
  FOREACH module_schema IN ARRAY ARRAY[
    'shared', 'identity_and_access', 'platform_configuration', 'provider_profile',
    'provider_availability', 'discovery_search', 'direct_messaging', 'provider_reviews',
    'trust_and_safety', 'listing_billing', 'provider_analytics', 'user_notifications',
    'media_processing'
  ]
  LOOP
    EXECUTE format('GRANT USAGE ON SCHEMA %I TO peach_app', module_schema);
    EXECUTE format(
      'GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA %I TO peach_app',
      module_schema
    );
    EXECUTE format(
      'ALTER DEFAULT PRIVILEGES IN SCHEMA %I GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO peach_app',
      module_schema
    );
  END LOOP;
END
$$;

-- The audit log is append-only for the application.
REVOKE UPDATE, DELETE ON shared.audit_log FROM peach_app;
GRANT INSERT, SELECT ON shared.audit_log TO peach_app;
