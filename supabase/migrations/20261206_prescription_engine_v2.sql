-- =============================================================================
-- RADHAKRISHNA HOSPITAL MANAGEMENT SYSTEM
-- PRESCRIPTION ENGINE V2 — BACKWARD-COMPATIBLE STRUCTURED CLINICAL SCHEMA
-- =============================================================================
-- Safe & idempotent on existing databases. Zero destructive changes to patient,
-- visit, or legacy prescription records.
-- =============================================================================

-- 1. Patient allergy status on master patient record
ALTER TABLE IF EXISTS public.patients
  ADD COLUMN IF NOT EXISTS allergy_status TEXT NOT NULL DEFAULT 'not_recorded';

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'patients_allergy_status_check'
      AND conrelid = 'public.patients'::regclass
  ) THEN
    ALTER TABLE public.patients
      ADD CONSTRAINT patients_allergy_status_check
      CHECK (allergy_status IN ('not_recorded', 'no_known_allergies', 'documented'));
  END IF;
END $$;

-- 2. Medicine Master & Verified Formulations
CREATE TABLE IF NOT EXISTS public.medicine_master (
  id                     UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slug                   TEXT UNIQUE,
  generic_name           TEXT NOT NULL,
  active_ingredients     TEXT[] NOT NULL DEFAULT '{}',
  drug_class             TEXT,
  clinical_notes         TEXT,
  contraindication_notes TEXT,
  is_verified            BOOLEAN NOT NULL DEFAULT TRUE,
  deleted_at             TIMESTAMPTZ,
  created_at             TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at             TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.medicine_formulations (
  id                     UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slug                   TEXT UNIQUE,
  master_id              UUID REFERENCES public.medicine_master(id) ON DELETE CASCADE,
  brand_name             TEXT,
  display_name           TEXT NOT NULL,
  dosage_form            TEXT NOT NULL,
  strength_value         TEXT,
  strength_unit          TEXT,
  volume_value           TEXT,
  volume_unit            TEXT,
  pack_unit              TEXT,
  allowed_routes         TEXT[] NOT NULL DEFAULT '{}',
  default_route          TEXT,
  allowed_food_relations TEXT[] NOT NULL DEFAULT '{}',
  is_verified            BOOLEAN NOT NULL DEFAULT TRUE,
  is_active              BOOLEAN NOT NULL DEFAULT TRUE,
  deleted_at             TIMESTAMPTZ,
  created_at             TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at             TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. Patient Allergies & Clinical Observations
CREATE TABLE IF NOT EXISTS public.patient_allergies (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  patient_id    UUID NOT NULL REFERENCES public.patients(id) ON DELETE CASCADE,
  allergen_name TEXT NOT NULL,
  reaction      TEXT,
  severity      TEXT NOT NULL DEFAULT 'moderate'
                  CHECK (severity IN ('mild', 'moderate', 'severe')),
  status        TEXT NOT NULL DEFAULT 'active'
                  CHECK (status IN ('active', 'resolved')),
  recorded_by   UUID,
  recorded_name TEXT,
  deleted_at    TIMESTAMPTZ,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.clinical_observations (
  id                   UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  visit_id             UUID,
  patient_id           UUID NOT NULL,
  prescription_id      UUID,
  chief_complaints     TEXT,
  medical_history      TEXT,
  current_medications  TEXT,
  vitals               JSONB,
  examination_findings TEXT,
  recorded_by          UUID,
  created_at           TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at           TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 4. Doctor-Defined Prescription & Advice Templates
CREATE TABLE IF NOT EXISTS public.prescription_templates (
  id                    UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  doctor_id             UUID,
  name                  TEXT NOT NULL,
  template_type         TEXT NOT NULL DEFAULT 'prescription'
                          CHECK (template_type IN ('prescription', 'advice', 'restriction')),
  diagnosis             TEXT,
  diagnosis_type        TEXT DEFAULT 'provisional',
  advice                TEXT,
  activity_restrictions TEXT,
  items_snapshot        JSONB NOT NULL DEFAULT '[]'::jsonb,
  lab_tests             TEXT[] NOT NULL DEFAULT '{}',
  is_shared             BOOLEAN NOT NULL DEFAULT FALSE,
  deleted_at            TIMESTAMPTZ,
  created_at            TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at            TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 5. Upgrade Prescriptions Table (Non-destructive; legacy rows default to 'finalised')
ALTER TABLE IF EXISTS public.prescriptions ADD COLUMN IF NOT EXISTS rx_number TEXT;
ALTER TABLE IF EXISTS public.prescriptions ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'finalised';
ALTER TABLE IF EXISTS public.prescriptions ADD COLUMN IF NOT EXISTS diagnosis TEXT;
ALTER TABLE IF EXISTS public.prescriptions ADD COLUMN IF NOT EXISTS diagnosis_type TEXT DEFAULT 'provisional';
ALTER TABLE IF EXISTS public.prescriptions ADD COLUMN IF NOT EXISTS chief_complaints TEXT;
ALTER TABLE IF EXISTS public.prescriptions ADD COLUMN IF NOT EXISTS medical_history TEXT;
ALTER TABLE IF EXISTS public.prescriptions ADD COLUMN IF NOT EXISTS current_medications TEXT;
ALTER TABLE IF EXISTS public.prescriptions ADD COLUMN IF NOT EXISTS vitals JSONB;
ALTER TABLE IF EXISTS public.prescriptions ADD COLUMN IF NOT EXISTS clinical_examination TEXT;
ALTER TABLE IF EXISTS public.prescriptions ADD COLUMN IF NOT EXISTS allergy_status TEXT DEFAULT 'not_recorded';
ALTER TABLE IF EXISTS public.prescriptions ADD COLUMN IF NOT EXISTS allergy_snapshot JSONB;
ALTER TABLE IF EXISTS public.prescriptions ADD COLUMN IF NOT EXISTS activity_restrictions TEXT;
ALTER TABLE IF EXISTS public.prescriptions ADD COLUMN IF NOT EXISTS additional_note TEXT;
ALTER TABLE IF EXISTS public.prescriptions ADD COLUMN IF NOT EXISTS follow_up_date DATE;
ALTER TABLE IF EXISTS public.prescriptions ADD COLUMN IF NOT EXISTS follow_up_instructions TEXT;
ALTER TABLE IF EXISTS public.prescriptions ADD COLUMN IF NOT EXISTS doctor_snapshot JSONB;
ALTER TABLE IF EXISTS public.prescriptions ADD COLUMN IF NOT EXISTS patient_snapshot JSONB;
ALTER TABLE IF EXISTS public.prescriptions ADD COLUMN IF NOT EXISTS clinical_warnings_acknowledged JSONB;
ALTER TABLE IF EXISTS public.prescriptions ADD COLUMN IF NOT EXISTS amendment_reason TEXT;
ALTER TABLE IF EXISTS public.prescriptions ADD COLUMN IF NOT EXISTS amended_from_id UUID;
ALTER TABLE IF EXISTS public.prescriptions ADD COLUMN IF NOT EXISTS idempotency_key TEXT;
ALTER TABLE IF EXISTS public.prescriptions ADD COLUMN IF NOT EXISTS reviewed_at TIMESTAMPTZ;
ALTER TABLE IF EXISTS public.prescriptions ADD COLUMN IF NOT EXISTS finalised_at TIMESTAMPTZ;
ALTER TABLE IF EXISTS public.prescriptions ADD COLUMN IF NOT EXISTS finalised_by UUID;
ALTER TABLE IF EXISTS public.prescriptions ADD COLUMN IF NOT EXISTS cancelled_at TIMESTAMPTZ;
ALTER TABLE IF EXISTS public.prescriptions ADD COLUMN IF NOT EXISTS cancelled_reason TEXT;
ALTER TABLE IF EXISTS public.prescriptions ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'prescriptions_status_check'
      AND conrelid = 'public.prescriptions'::regclass
  ) THEN
    ALTER TABLE public.prescriptions
      ADD CONSTRAINT prescriptions_status_check
      CHECK (status IN ('draft', 'reviewed', 'finalised', 'amended', 'cancelled'));
  END IF;
END $$;

-- 6. Upgrade Prescription Items Table (Preserves legacy columns + adds structured clinical fields)
ALTER TABLE IF EXISTS public.prescription_items ADD COLUMN IF NOT EXISTS sort_order INT DEFAULT 0;
ALTER TABLE IF EXISTS public.prescription_items ADD COLUMN IF NOT EXISTS generic_name TEXT;
ALTER TABLE IF EXISTS public.prescription_items ADD COLUMN IF NOT EXISTS brand_name TEXT;
ALTER TABLE IF EXISTS public.prescription_items ADD COLUMN IF NOT EXISTS dosage_form TEXT;
ALTER TABLE IF EXISTS public.prescription_items ADD COLUMN IF NOT EXISTS strength_value TEXT;
ALTER TABLE IF EXISTS public.prescription_items ADD COLUMN IF NOT EXISTS strength_unit TEXT;
ALTER TABLE IF EXISTS public.prescription_items ADD COLUMN IF NOT EXISTS prescribed_dose TEXT;
ALTER TABLE IF EXISTS public.prescription_items ADD COLUMN IF NOT EXISTS dose_unit TEXT;
ALTER TABLE IF EXISTS public.prescription_items ADD COLUMN IF NOT EXISTS route TEXT;
ALTER TABLE IF EXISTS public.prescription_items ADD COLUMN IF NOT EXISTS frequency_type TEXT;
ALTER TABLE IF EXISTS public.prescription_items ADD COLUMN IF NOT EXISTS frequency_code TEXT;
ALTER TABLE IF EXISTS public.prescription_items ADD COLUMN IF NOT EXISTS frequency_label TEXT;
ALTER TABLE IF EXISTS public.prescription_items ADD COLUMN IF NOT EXISTS interval_hours INT;
ALTER TABLE IF EXISTS public.prescription_items ADD COLUMN IF NOT EXISTS specific_times TEXT[];
ALTER TABLE IF EXISTS public.prescription_items ADD COLUMN IF NOT EXISTS dose_evening BOOLEAN DEFAULT FALSE;
ALTER TABLE IF EXISTS public.prescription_items ADD COLUMN IF NOT EXISTS food_relation TEXT;
ALTER TABLE IF EXISTS public.prescription_items ADD COLUMN IF NOT EXISTS food_custom_instruction TEXT;
ALTER TABLE IF EXISTS public.prescription_items ADD COLUMN IF NOT EXISTS duration_value INT;
ALTER TABLE IF EXISTS public.prescription_items ADD COLUMN IF NOT EXISTS duration_unit TEXT;
ALTER TABLE IF EXISTS public.prescription_items ADD COLUMN IF NOT EXISTS duration_until_date DATE;
ALTER TABLE IF EXISTS public.prescription_items ADD COLUMN IF NOT EXISTS is_ongoing BOOLEAN DEFAULT FALSE;
ALTER TABLE IF EXISTS public.prescription_items ADD COLUMN IF NOT EXISTS application_site TEXT;
ALTER TABLE IF EXISTS public.prescription_items ADD COLUMN IF NOT EXISTS laterality TEXT;
ALTER TABLE IF EXISTS public.prescription_items ADD COLUMN IF NOT EXISTS dispensing_quantity NUMERIC;
ALTER TABLE IF EXISTS public.prescription_items ADD COLUMN IF NOT EXISTS dispensing_unit TEXT;
ALTER TABLE IF EXISTS public.prescription_items ADD COLUMN IF NOT EXISTS special_instructions TEXT;
ALTER TABLE IF EXISTS public.prescription_items ADD COLUMN IF NOT EXISTS prn_indication TEXT;
ALTER TABLE IF EXISTS public.prescription_items ADD COLUMN IF NOT EXISTS prn_max_daily TEXT;
ALTER TABLE IF EXISTS public.prescription_items ADD COLUMN IF NOT EXISTS active_ingredients TEXT[];
ALTER TABLE IF EXISTS public.prescription_items ADD COLUMN IF NOT EXISTS product_snapshot JSONB;

-- 7. Prescription Revision Audit Snapshots (Immutable amendment/lifecycle trail)
CREATE TABLE IF NOT EXISTS public.prescription_revisions (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  prescription_id UUID NOT NULL REFERENCES public.prescriptions(id) ON DELETE CASCADE,
  revision_number INT NOT NULL DEFAULT 1,
  action          TEXT NOT NULL
                    CHECK (action IN ('created', 'updated_draft', 'reviewed', 'finalised', 'amended', 'cancelled')),
  reason          TEXT,
  snapshot        JSONB NOT NULL,
  actor_id        UUID,
  actor_name      TEXT,
  actor_role      TEXT,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 8. Sequences, Reference Number Generator & Indexes
CREATE SEQUENCE IF NOT EXISTS public.rx_number_seq START WITH 1001;

CREATE OR REPLACE FUNCTION public.generate_next_rx_number()
RETURNS TEXT LANGUAGE sql AS $$
  SELECT 'RX-' || TO_CHAR(CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Kolkata', 'YYYYMMDD') || '-' || LPAD(nextval('public.rx_number_seq')::TEXT, 4, '0');
$$;

CREATE UNIQUE INDEX IF NOT EXISTS idx_prescriptions_rx_number_unique
  ON public.prescriptions (rx_number)
  WHERE rx_number IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS idx_prescriptions_idempotency_unique
  ON public.prescriptions (idempotency_key)
  WHERE idempotency_key IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_prescriptions_status_created
  ON public.prescriptions (status, created_at DESC)
  WHERE deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_patient_allergies_patient
  ON public.patient_allergies (patient_id, status)
  WHERE deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_prescription_revisions_rx
  ON public.prescription_revisions (prescription_id, revision_number DESC);

CREATE INDEX IF NOT EXISTS idx_medicine_formulations_form
  ON public.medicine_formulations (dosage_form, display_name)
  WHERE deleted_at IS NULL AND is_active = TRUE;

CREATE INDEX IF NOT EXISTS idx_prescription_templates_doctor
  ON public.prescription_templates (doctor_id, template_type)
  WHERE deleted_at IS NULL;

-- 9. Database-Level Immutability Guard for Finalised & Amended Prescriptions
CREATE OR REPLACE FUNCTION public.prevent_silent_finalised_rx_overwrite()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
  IF OLD.status = 'cancelled' AND NEW.deleted_at IS NULL AND NEW.status <> 'cancelled' THEN
    RAISE EXCEPTION 'Cancelled prescription (%) cannot be reactivated; create a new prescription instead.', OLD.id;
  END IF;

  IF OLD.status IN ('finalised', 'amended') AND NEW.deleted_at IS NULL THEN
    -- Only explicit lifecycle transition to 'amended' or 'cancelled' may update a finalised/amended Rx row
    IF NEW.status NOT IN ('amended', 'cancelled') THEN
      RAISE EXCEPTION 'Finalised prescription (%) cannot be overwritten silently; create an amendment revision instead.', OLD.id;
    END IF;
    IF NEW.status = 'amended' AND COALESCE(TRIM(NEW.amendment_reason), '') = '' THEN
      RAISE EXCEPTION 'Amending a finalised prescription requires a documented amendment_reason.';
    END IF;
    IF NEW.status = 'cancelled' AND COALESCE(TRIM(NEW.cancelled_reason), '') = '' THEN
      RAISE EXCEPTION 'Cancelling a finalised prescription requires a documented cancelled_reason.';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_prescriptions_immutability ON public.prescriptions;
CREATE TRIGGER trg_prescriptions_immutability
  BEFORE UPDATE ON public.prescriptions
  FOR EACH ROW
  EXECUTE FUNCTION public.prevent_silent_finalised_rx_overwrite();

-- 10. Transactional Prescription Save RPC
CREATE OR REPLACE FUNCTION public.save_prescription_transactional(
  p_rx JSONB,
  p_items JSONB DEFAULT '[]'::jsonb,
  p_lab_tests JSONB DEFAULT '[]'::jsonb,
  p_actor JSONB DEFAULT '{}'::jsonb
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_rx_id UUID := CASE WHEN (p_rx->>'id') ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN (p_rx->>'id')::UUID ELSE gen_random_uuid() END;
  v_existing public.prescriptions%ROWTYPE;
  v_has_existing BOOLEAN := FALSE;
  v_status TEXT := COALESCE(NULLIF(p_rx->>'status', ''), 'finalised');
  v_rx_number TEXT;
  v_rev_num INT;
  v_visit_id UUID := CASE WHEN (p_rx->>'visit_id') ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN (p_rx->>'visit_id')::UUID ELSE NULL END;
  v_patient_id UUID := CASE WHEN (p_rx->>'patient_id') ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN (p_rx->>'patient_id')::UUID ELSE NULL END;
  v_doctor_id UUID := CASE WHEN (p_rx->>'doctor_id') ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN (p_rx->>'doctor_id')::UUID ELSE NULL END;
  v_actor_id UUID := CASE WHEN (p_actor->>'userId') ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN (p_actor->>'userId')::UUID ELSE NULL END;
  v_amended_from UUID := CASE WHEN (p_rx->>'amended_from_id') ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN (p_rx->>'amended_from_id')::UUID ELSE NULL END;
  v_idempotency TEXT := NULLIF(TRIM(p_rx->>'idempotency_key'), '');
  v_now TIMESTAMPTZ := NOW();
  v_item JSONB;
  v_lab JSONB;
  v_idx INT := 0;
  v_items_arr JSONB := CASE WHEN jsonb_typeof(p_items) = 'array' THEN p_items ELSE '[]'::jsonb END;
  v_labs_arr JSONB := CASE WHEN jsonb_typeof(p_lab_tests) = 'array' THEN p_lab_tests ELSE '[]'::jsonb END;
BEGIN
  -- Deduplicate retries by idempotency_key when present
  IF v_idempotency IS NOT NULL THEN
    SELECT * INTO v_existing FROM public.prescriptions WHERE idempotency_key = v_idempotency LIMIT 1;
    IF FOUND THEN
      RETURN jsonb_build_object('prescription_id', v_existing.id, 'rx_number', v_existing.rx_number, 'status', v_existing.status, 'deduplicated', TRUE);
    END IF;
  END IF;

  SELECT * INTO v_existing FROM public.prescriptions WHERE id = v_rx_id FOR UPDATE;
  v_has_existing := FOUND;

  IF v_has_existing AND v_existing.status = 'cancelled' THEN
    RAISE EXCEPTION 'Cancelled prescription cannot be overwritten; create a new prescription instead.';
  END IF;

  IF v_has_existing AND v_existing.status IN ('finalised', 'amended') AND v_status <> 'amended' THEN
    RAISE EXCEPTION 'Finalised prescription cannot be silently overwritten.';
  END IF;

  IF v_has_existing AND v_existing.rx_number IS NOT NULL THEN
    v_rx_number := v_existing.rx_number;
  ELSE
    v_rx_number := COALESCE(NULLIF(p_rx->>'rx_number', ''), public.generate_next_rx_number());
  END IF;

  INSERT INTO public.prescriptions (
    id, rx_number, visit_id, doctor_id, patient_id, status,
    diagnosis, diagnosis_type, chief_complaints, medical_history, current_medications,
    vitals, clinical_examination, allergy_status, allergy_snapshot,
    notes, activity_restrictions, additional_note,
    follow_up_date, follow_up_instructions,
    uaid, stay_day_number, doctor_snapshot, patient_snapshot,
    clinical_warnings_acknowledged, amendment_reason, amended_from_id, idempotency_key,
    reviewed_at, finalised_at, finalised_by, version, created_at, updated_at
  ) VALUES (
    v_rx_id,
    v_rx_number,
    v_visit_id,
    v_doctor_id,
    v_patient_id,
    v_status,
    NULLIF(p_rx->>'diagnosis', ''),
    COALESCE(NULLIF(p_rx->>'diagnosis_type', ''), 'provisional'),
    NULLIF(p_rx->>'chief_complaints', ''),
    NULLIF(p_rx->>'medical_history', ''),
    NULLIF(p_rx->>'current_medications', ''),
    p_rx->'vitals',
    NULLIF(p_rx->>'clinical_examination', ''),
    COALESCE(NULLIF(p_rx->>'allergy_status', ''), 'not_recorded'),
    p_rx->'allergy_snapshot',
    NULLIF(p_rx->>'notes', ''),
    NULLIF(p_rx->>'activity_restrictions', ''),
    NULLIF(p_rx->>'additional_note', ''),
    CASE WHEN (p_rx->>'follow_up_date') ~ '^\d{4}-\d{2}-\d{2}' THEN SUBSTR(p_rx->>'follow_up_date', 1, 10)::DATE ELSE NULL END,
    NULLIF(p_rx->>'follow_up_instructions', ''),
    NULLIF(p_rx->>'uaid', ''),
    NULLIF(p_rx->>'stay_day_number', '')::INT,
    p_rx->'doctor_snapshot',
    p_rx->'patient_snapshot',
    p_rx->'clinical_warnings_acknowledged',
    NULLIF(p_rx->>'amendment_reason', ''),
    v_amended_from,
    v_idempotency,
    CASE WHEN v_status IN ('reviewed', 'finalised', 'amended') THEN COALESCE(NULLIF(p_rx->>'reviewed_at', '')::TIMESTAMPTZ, v_now) ELSE NULL END,
    CASE WHEN v_status IN ('finalised', 'amended') THEN COALESCE(NULLIF(p_rx->>'finalised_at', '')::TIMESTAMPTZ, v_now) ELSE NULL END,
    CASE WHEN v_status IN ('finalised', 'amended') THEN v_actor_id ELSE NULL END,
    CASE WHEN v_has_existing THEN COALESCE(v_existing.version, 1) + 1 ELSE 1 END,
    CASE WHEN v_has_existing THEN COALESCE(v_existing.created_at, v_now) ELSE v_now END,
    v_now
  )
  ON CONFLICT (id) DO UPDATE SET
    status = EXCLUDED.status,
    diagnosis = EXCLUDED.diagnosis,
    diagnosis_type = EXCLUDED.diagnosis_type,
    chief_complaints = EXCLUDED.chief_complaints,
    medical_history = EXCLUDED.medical_history,
    current_medications = EXCLUDED.current_medications,
    vitals = EXCLUDED.vitals,
    clinical_examination = EXCLUDED.clinical_examination,
    allergy_status = EXCLUDED.allergy_status,
    allergy_snapshot = EXCLUDED.allergy_snapshot,
    notes = EXCLUDED.notes,
    activity_restrictions = EXCLUDED.activity_restrictions,
    additional_note = EXCLUDED.additional_note,
    follow_up_date = EXCLUDED.follow_up_date,
    follow_up_instructions = EXCLUDED.follow_up_instructions,
    doctor_snapshot = EXCLUDED.doctor_snapshot,
    patient_snapshot = EXCLUDED.patient_snapshot,
    clinical_warnings_acknowledged = EXCLUDED.clinical_warnings_acknowledged,
    amendment_reason = EXCLUDED.amendment_reason,
    reviewed_at = COALESCE(EXCLUDED.reviewed_at, public.prescriptions.reviewed_at),
    finalised_at = COALESCE(EXCLUDED.finalised_at, public.prescriptions.finalised_at),
    finalised_by = COALESCE(EXCLUDED.finalised_by, public.prescriptions.finalised_by),
    version = COALESCE(public.prescriptions.version, 1) + 1,
    updated_at = v_now;

  -- Replace draft/amended items atomically
  DELETE FROM public.prescription_items WHERE prescription_id = v_rx_id;
  v_idx := 0;
  FOR v_item IN SELECT * FROM jsonb_array_elements(v_items_arr) LOOP
    INSERT INTO public.prescription_items (
      id, prescription_id, sort_order, drug_id, drug_name,
      generic_name, brand_name, dosage_form,
      strength_value, strength_unit, prescribed_dose, dose_unit, route,
      frequency_type, frequency_code, frequency_label, interval_hours, specific_times,
      dose_morning, dose_afternoon, dose_evening, dose_night,
      dose_relation, food_relation, food_custom_instruction,
      num_days, duration_value, duration_unit, duration_until_date, is_ongoing,
      application_site, laterality,
      quantity, dispensing_quantity, dispensing_unit,
      special_instructions, prn_indication, prn_max_daily,
      active_ingredients, product_snapshot,
      is_custom, item_type, custom_unit, created_at
    ) VALUES (
      CASE WHEN (v_item->>'id') ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN (v_item->>'id')::UUID ELSE gen_random_uuid() END,
      v_rx_id,
      COALESCE(NULLIF(v_item->>'sort_order', '')::INT, v_idx),
      CASE WHEN (v_item->>'drug_id') ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN (v_item->>'drug_id')::UUID ELSE NULL END,
      COALESCE(NULLIF(v_item->>'drug_name', ''), 'Medication'),
      NULLIF(v_item->>'generic_name', ''),
      NULLIF(v_item->>'brand_name', ''),
      NULLIF(v_item->>'dosage_form', ''),
      NULLIF(v_item->>'strength_value', ''),
      NULLIF(v_item->>'strength_unit', ''),
      NULLIF(v_item->>'prescribed_dose', ''),
      NULLIF(v_item->>'dose_unit', ''),
      NULLIF(v_item->>'route', ''),
      NULLIF(v_item->>'frequency_type', ''),
      NULLIF(v_item->>'frequency_code', ''),
      NULLIF(v_item->>'frequency_label', ''),
      NULLIF(v_item->>'interval_hours', '')::INT,
      CASE WHEN jsonb_typeof(v_item->'specific_times') = 'array' THEN ARRAY(SELECT jsonb_array_elements_text(v_item->'specific_times')) ELSE '{}'::TEXT[] END,
      COALESCE((v_item->>'dose_morning')::BOOLEAN, FALSE),
      COALESCE((v_item->>'dose_afternoon')::BOOLEAN, FALSE),
      COALESCE((v_item->>'dose_evening')::BOOLEAN, FALSE),
      COALESCE((v_item->>'dose_night')::BOOLEAN, FALSE),
      COALESCE(NULLIF(v_item->>'dose_relation', ''), 'not_applicable'),
      NULLIF(v_item->>'food_relation', ''),
      NULLIF(v_item->>'food_custom_instruction', ''),
      COALESCE(NULLIF(v_item->>'num_days', '')::INT, 1),
      NULLIF(v_item->>'duration_value', '')::INT,
      NULLIF(v_item->>'duration_unit', ''),
      CASE WHEN (v_item->>'duration_until_date') ~ '^\d{4}-\d{2}-\d{2}' THEN SUBSTR(v_item->>'duration_until_date', 1, 10)::DATE ELSE NULL END,
      COALESCE((v_item->>'is_ongoing')::BOOLEAN, FALSE),
      NULLIF(v_item->>'application_site', ''),
      NULLIF(v_item->>'laterality', ''),
      COALESCE(NULLIF(v_item->>'quantity', '')::INT, 1),
      NULLIF(v_item->>'dispensing_quantity', '')::NUMERIC,
      NULLIF(v_item->>'dispensing_unit', ''),
      NULLIF(v_item->>'special_instructions', ''),
      NULLIF(v_item->>'prn_indication', ''),
      NULLIF(v_item->>'prn_max_daily', ''),
      CASE WHEN jsonb_typeof(v_item->'active_ingredients') = 'array' THEN ARRAY(SELECT jsonb_array_elements_text(v_item->'active_ingredients')) ELSE '{}'::TEXT[] END,
      v_item->'product_snapshot',
      COALESCE((v_item->>'is_custom')::BOOLEAN, FALSE),
      NULLIF(v_item->>'item_type', ''),
      NULLIF(v_item->>'custom_unit', ''),
      v_now
    );
    v_idx := v_idx + 1;
  END LOOP;

  -- Replace lab test orders atomically
  DELETE FROM public.lab_test_orders WHERE prescription_id = v_rx_id;
  FOR v_lab IN SELECT * FROM jsonb_array_elements(v_labs_arr) LOOP
    INSERT INTO public.lab_test_orders (id, prescription_id, test_name, notes, created_at)
    VALUES (
      CASE WHEN (v_lab->>'id') ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN (v_lab->>'id')::UUID ELSE gen_random_uuid() END,
      v_rx_id,
      COALESCE(NULLIF(v_lab->>'test_name', ''), v_lab#>>'{}'),
      NULLIF(v_lab->>'notes', ''),
      v_now
    );
  END LOOP;

  -- Append immutable revision record
  SELECT COALESCE(MAX(revision_number), 0) + 1 INTO v_rev_num
  FROM public.prescription_revisions
  WHERE prescription_id = v_rx_id;

  INSERT INTO public.prescription_revisions (
    prescription_id, revision_number, action, reason, snapshot, actor_id, actor_name, actor_role, created_at
  ) VALUES (
    v_rx_id,
    v_rev_num,
    CASE
      WHEN v_status = 'finalised' THEN 'finalised'
      WHEN v_status = 'reviewed' THEN 'reviewed'
      WHEN v_status = 'amended' THEN 'amended'
      WHEN v_rev_num = 1 THEN 'created'
      ELSE 'updated_draft'
    END,
    COALESCE(NULLIF(p_rx->>'amendment_reason', ''), NULLIF(p_rx->>'cancelled_reason', '')),
    jsonb_build_object('prescription', p_rx, 'items', v_items_arr, 'lab_tests', v_labs_arr, 'rx_number', v_rx_number),
    v_actor_id,
    NULLIF(p_actor->>'displayName', ''),
    NULLIF(p_actor->>'role', ''),
    v_now
  );

  -- Only finalised/amended prescriptions mark an OPD visit as completed
  IF v_status IN ('finalised', 'amended') AND v_visit_id IS NOT NULL THEN
    UPDATE public.visits
    SET status = 'completed',
        follow_up_date = COALESCE(CASE WHEN (p_rx->>'follow_up_date') ~ '^\d{4}-\d{2}-\d{2}' THEN SUBSTR(p_rx->>'follow_up_date', 1, 10)::DATE ELSE NULL END, follow_up_date),
        instructions = COALESCE(NULLIF(p_rx->>'notes', ''), instructions),
        updated_at = v_now
    WHERE id = v_visit_id;
  END IF;

  RETURN jsonb_build_object(
    'prescription_id', v_rx_id,
    'rx_number', v_rx_number,
    'status', v_status,
    'revision_number', v_rev_num,
    'deduplicated', FALSE
  );
END;
$$;

-- 11. Disable RLS & Grant Access (consistent with Publishable & Secret keys)
ALTER TABLE public.medicine_master       DISABLE ROW LEVEL SECURITY;
ALTER TABLE public.medicine_formulations DISABLE ROW LEVEL SECURITY;
ALTER TABLE public.patient_allergies     DISABLE ROW LEVEL SECURITY;
ALTER TABLE public.clinical_observations DISABLE ROW LEVEL SECURITY;
ALTER TABLE public.prescription_templates DISABLE ROW LEVEL SECURITY;
ALTER TABLE public.prescription_revisions DISABLE ROW LEVEL SECURITY;

GRANT ALL ON ALL TABLES IN SCHEMA public TO anon, authenticated, service_role;
GRANT ALL ON ALL SEQUENCES IN SCHEMA public TO anon, authenticated, service_role;
GRANT ALL ON ALL ROUTINES IN SCHEMA public TO anon, authenticated, service_role;

DO $$
DECLARE
  v_table TEXT;
  v_tables TEXT[] := ARRAY[
    'patient_allergies',
    'clinical_observations',
    'prescription_templates',
    'prescription_revisions'
  ];
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    FOREACH v_table IN ARRAY v_tables LOOP
      BEGIN
        EXECUTE format('ALTER PUBLICATION supabase_realtime ADD TABLE public.%I', v_table);
      EXCEPTION
        WHEN duplicate_object THEN NULL;
        WHEN undefined_table THEN NULL;
        WHEN others THEN NULL;
      END;
    END LOOP;
  END IF;

  FOREACH v_table IN ARRAY v_tables LOOP
    EXECUTE format('ALTER TABLE public.%I REPLICA IDENTITY FULL', v_table);
  END LOOP;
END $$;

NOTIFY pgrst, 'reload schema';
