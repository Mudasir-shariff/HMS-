-- =============================================================================
-- Migration: Shared Cross-Desk Follow-Up Reminders & Family Shared-Phone Guard
-- Date: 2026-11-28
-- =============================================================================

-- 1. Cross-desk persistent follow-up reminder tracking
CREATE TABLE IF NOT EXISTS public.follow_up_reminders (
  visit_id      UUID PRIMARY KEY REFERENCES public.visits(id) ON DELETE CASCADE,
  status        TEXT NOT NULL DEFAULT 'pending'
                  CHECK (status IN ('pending', 'sent', 'confirmed', 'rescheduled', 'cancelled')),
  opened_at     TIMESTAMPTZ,
  sent_at       TIMESTAMPTZ,
  confirmed_at  TIMESTAMPTZ,
  notes         TEXT,
  updated_by    TEXT,
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_follow_up_reminders_status
  ON public.follow_up_reminders(status, updated_at DESC);

ALTER TABLE public.follow_up_reminders DISABLE ROW LEVEL SECURITY;
GRANT ALL ON TABLE public.follow_up_reminders TO anon, authenticated, service_role;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    BEGIN
      ALTER PUBLICATION supabase_realtime ADD TABLE public.follow_up_reminders;
    EXCEPTION WHEN duplicate_object THEN NULL;
    END;
  END IF;
END $$;

ALTER TABLE public.follow_up_reminders REPLICA IDENTITY FULL;

-- 2. Upgrade register_patient_and_visit_atomic so shared family phone numbers
--    can register a brand-new family member without overwriting existing records
DROP FUNCTION IF EXISTS public.register_patient_and_visit_atomic(
  TEXT, INT, TEXT, UUID, TEXT, BOOLEAN, BOOLEAN, TEXT, TEXT
);

CREATE OR REPLACE FUNCTION public.register_patient_and_visit_atomic(
  p_name TEXT,
  p_age INT,
  p_phone TEXT,
  p_doctor_id UUID DEFAULT NULL,
  p_blood_group TEXT DEFAULT NULL,
  p_has_bp BOOLEAN DEFAULT FALSE,
  p_has_sugar BOOLEAN DEFAULT FALSE,
  p_other_conditions TEXT DEFAULT NULL,
  p_uhid TEXT DEFAULT NULL,
  p_force_new BOOLEAN DEFAULT FALSE
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_patient RECORD;
  v_visit RECORD;
  v_uhid TEXT;
  v_visit_number TEXT;
  v_token_number INT;
  v_patient_id UUID := NULL;
  v_visit_id UUID;
BEGIN
  IF p_uhid IS NOT NULL AND p_uhid != '' AND NOT COALESCE(p_force_new, FALSE) THEN
    SELECT * INTO v_patient FROM public.patients WHERE uhid = UPPER(TRIM(p_uhid)) AND deleted_at IS NULL LIMIT 1 FOR UPDATE;
    IF FOUND THEN
      v_patient_id := v_patient.id;
    END IF;
  END IF;

  IF NOT COALESCE(p_force_new, FALSE) AND v_patient_id IS NULL AND p_phone IS NOT NULL AND LENGTH(TRIM(p_phone)) >= 10 THEN
    SELECT * INTO v_patient FROM public.patients WHERE phone = TRIM(p_phone) AND deleted_at IS NULL LIMIT 1 FOR UPDATE;
    IF FOUND THEN
      v_patient_id := v_patient.id;
    END IF;
  END IF;

  IF v_patient_id IS NOT NULL THEN
    v_patient_id := v_patient.id;
    v_uhid := v_patient.uhid;
    UPDATE public.patients
    SET name = TRIM(p_name),
        age = p_age,
        blood_group = COALESCE(p_blood_group, blood_group),
        has_bp = p_has_bp,
        has_sugar = p_has_sugar,
        other_conditions = COALESCE(p_other_conditions, other_conditions),
        updated_at = NOW()
    WHERE id = v_patient_id
    RETURNING * INTO v_patient;
  ELSE
    v_uhid := public.generate_next_uhid();
    v_patient_id := gen_random_uuid();

    INSERT INTO public.patients (
      id, uhid, name, age, phone, blood_group, has_bp, has_sugar, other_conditions, version, created_at, updated_at
    ) VALUES (
      v_patient_id, v_uhid, TRIM(p_name), p_age, TRIM(p_phone), p_blood_group, p_has_bp, p_has_sugar, p_other_conditions, 1, NOW(), NOW()
    ) RETURNING * INTO v_patient;
  END IF;

  v_token_number := public.generate_next_daily_token(p_doctor_id);
  v_visit_number := public.generate_next_visit_number();
  v_visit_id := gen_random_uuid();

  INSERT INTO public.visits (
    id, visit_number, patient_id, doctor_id, token_number, status, version, created_at, updated_at
  ) VALUES (
    v_visit_id, v_visit_number, v_patient_id, p_doctor_id, v_token_number, 'waiting', 1, NOW(), NOW()
  ) RETURNING * INTO v_visit;

  RETURN jsonb_build_object(
    'patient', to_jsonb(v_patient),
    'visit', to_jsonb(v_visit)
  );
END;
$$;

GRANT ALL ON ALL ROUTINES IN SCHEMA public TO anon, authenticated, service_role;
