-- =============================================================================
-- RADHAKRISHNA HMS: REMOVE RECEPTIONIST LOGIN / ACCOUNT ONLY (DOCTOR PORTAL ONLY)
-- Preserves all patients, visits, prescriptions, templates, allergies, and medicines.
-- =============================================================================

ALTER TABLE IF EXISTS public.user_profiles
  ALTER COLUMN role SET DEFAULT 'doctor';

DELETE FROM public.user_profiles
WHERE role = 'receptionist'
   OR id = '10000000-0000-4000-a000-000000000001'
   OR UPPER(email) = 'RKHOSPITAL';

DO $$
BEGIN
  IF to_regclass('public.users') IS NOT NULL THEN
    EXECUTE 'DELETE FROM public.users WHERE role = ''receptionist'' OR UPPER(email) = ''RKHOSPITAL''';
  END IF;
END $$;

NOTIFY pgrst, 'reload schema';
