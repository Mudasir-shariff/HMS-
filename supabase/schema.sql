-- =============================================================================
-- RADHAKRISHNA HOSPITAL MANAGEMENT SYSTEM
-- SINGLE CONSOLIDATED DATABASE, INDEXES, REALTIME & ACCOUNT SCHEMA
-- =============================================================================
-- Paste and run this ENTIRE script in the Supabase SQL Editor.
-- Safe and idempotent on both fresh and existing databases. It configures:
--   1. Extensions & legacy pharmacy module cleanup.
--   2. All active hospital tables, constraints, and safe column upgrades
--      (including patients.gender and follow_up_reminders).
--   3. Lock-free B-tree performance indexes across queues, patients, Rx & IP.
--   4. Atomic sequences, advisory-locked token generator & registration RPC.
--   5. RLS settings & grants compatible with Publishable and Secret API keys.
--   6. Full Supabase Realtime publication + REPLICA IDENTITY FULL.
--   7. Legacy demo data purge & single-login portal accounts
--      (Receptionist: RKHOSPITAL | Doctor: Doctor@RK).
-- =============================================================================

CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- -----------------------------------------------------------------------------
-- 1. LEGACY PHARMACY MODULE CLEANUP
-- -----------------------------------------------------------------------------

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    BEGIN
      ALTER PUBLICATION supabase_realtime DROP TABLE public.dispensing_items;
    EXCEPTION WHEN undefined_table THEN NULL; WHEN undefined_object THEN NULL; WHEN others THEN NULL;
    END;
    BEGIN
      ALTER PUBLICATION supabase_realtime DROP TABLE public.dispensings;
    EXCEPTION WHEN undefined_table THEN NULL; WHEN undefined_object THEN NULL; WHEN others THEN NULL;
    END;
    BEGIN
      ALTER PUBLICATION supabase_realtime DROP TABLE public.drugs;
    EXCEPTION WHEN undefined_table THEN NULL; WHEN undefined_object THEN NULL; WHEN others THEN NULL;
    END;
  END IF;
END $$;

DROP FUNCTION IF EXISTS public.dispense_prescription_atomic(UUID, UUID, UUID, TEXT, JSONB);

DROP INDEX IF EXISTS public.idx_drugs_name;
DROP INDEX IF EXISTS public.idx_drugs_stock;
DROP INDEX IF EXISTS public.idx_dispensings_rx_id;
DROP INDEX IF EXISTS public.idx_dispensings_patient_id;
DROP INDEX IF EXISTS public.idx_dispensings_created_at;

DROP TABLE IF EXISTS public.dispensing_items CASCADE;
DROP TABLE IF EXISTS public.dispensings CASCADE;
DROP TABLE IF EXISTS public.drugs CASCADE;

-- -----------------------------------------------------------------------------
-- 2. TABLES DEFINITION & COLUMN UPGRADES
-- -----------------------------------------------------------------------------

-- Staff Profiles (Direct auth & role mapping)
CREATE TABLE IF NOT EXISTS public.user_profiles (
  id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email               TEXT,
  password            TEXT,
  full_name           TEXT NOT NULL,
  role                TEXT NOT NULL DEFAULT 'receptionist',
  phone               TEXT,
  is_active           BOOLEAN NOT NULL DEFAULT TRUE,
  specialization      TEXT,
  consultation_room   TEXT,
  consultation_fee    NUMERIC DEFAULT 500,
  opd_timings         TEXT,
  version             INT DEFAULT 1,
  deleted_at          TIMESTAMPTZ,
  created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE IF EXISTS public.user_profiles DROP CONSTRAINT IF EXISTS user_profiles_id_fkey;
ALTER TABLE IF EXISTS public.user_profiles ADD COLUMN IF NOT EXISTS email TEXT;
ALTER TABLE IF EXISTS public.user_profiles ADD COLUMN IF NOT EXISTS password TEXT;
ALTER TABLE IF EXISTS public.user_profiles ADD COLUMN IF NOT EXISTS specialization TEXT;
ALTER TABLE IF EXISTS public.user_profiles ADD COLUMN IF NOT EXISTS consultation_room TEXT;
ALTER TABLE IF EXISTS public.user_profiles ADD COLUMN IF NOT EXISTS consultation_fee NUMERIC DEFAULT 500;
ALTER TABLE IF EXISTS public.user_profiles ADD COLUMN IF NOT EXISTS opd_timings TEXT;
ALTER TABLE IF EXISTS public.user_profiles ADD COLUMN IF NOT EXISTS version INT DEFAULT 1;
ALTER TABLE IF EXISTS public.user_profiles ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ;

-- Doctors Table (Canonical Key: id = user_id)
CREATE TABLE IF NOT EXISTS public.doctors (
  id                  UUID PRIMARY KEY,
  user_id             UUID NOT NULL,
  full_name           TEXT,
  specialization      TEXT,
  qualification       TEXT,
  reg_number          TEXT,
  phone               TEXT,
  consultation_room   TEXT,
  consultation_fee    NUMERIC DEFAULT 500,
  opd_timings         TEXT,
  is_available        BOOLEAN NOT NULL DEFAULT TRUE,
  version             INT DEFAULT 1,
  deleted_at          TIMESTAMPTZ,
  created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE IF EXISTS public.doctors DROP CONSTRAINT IF EXISTS doctors_user_id_fkey;
ALTER TABLE IF EXISTS public.doctors DROP CONSTRAINT IF EXISTS doctors_id_fkey;
ALTER TABLE IF EXISTS public.doctors ADD COLUMN IF NOT EXISTS full_name TEXT;
ALTER TABLE IF EXISTS public.doctors ADD COLUMN IF NOT EXISTS qualification TEXT;
ALTER TABLE IF EXISTS public.doctors ADD COLUMN IF NOT EXISTS reg_number TEXT;
ALTER TABLE IF EXISTS public.doctors ADD COLUMN IF NOT EXISTS phone TEXT;
ALTER TABLE IF EXISTS public.doctors ADD COLUMN IF NOT EXISTS consultation_fee NUMERIC DEFAULT 500;
ALTER TABLE IF EXISTS public.doctors ADD COLUMN IF NOT EXISTS opd_timings TEXT;
ALTER TABLE IF EXISTS public.doctors ADD COLUMN IF NOT EXISTS version INT DEFAULT 1;
ALTER TABLE IF EXISTS public.doctors ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ;

-- Patients Master Table
CREATE TABLE IF NOT EXISTS public.patients (
  id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  uhid                TEXT NOT NULL UNIQUE,
  name                TEXT NOT NULL,
  age                 INT NOT NULL,
  gender              TEXT CHECK (gender IS NULL OR gender IN ('Male', 'Female', 'Other')),
  phone               TEXT NOT NULL,
  blood_group         TEXT,
  has_bp              BOOLEAN DEFAULT FALSE,
  has_sugar           BOOLEAN DEFAULT FALSE,
  other_conditions    TEXT,
  version             INT DEFAULT 1,
  deleted_at          TIMESTAMPTZ,
  created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE IF EXISTS public.patients ADD COLUMN IF NOT EXISTS gender TEXT;
ALTER TABLE IF EXISTS public.patients ADD COLUMN IF NOT EXISTS allergy_status TEXT NOT NULL DEFAULT 'not_recorded';
ALTER TABLE IF EXISTS public.patients ADD COLUMN IF NOT EXISTS version INT DEFAULT 1;
ALTER TABLE IF EXISTS public.patients ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ;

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

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'patients_gender_check'
      AND conrelid = 'public.patients'::regclass
  ) THEN
    ALTER TABLE public.patients
      ADD CONSTRAINT patients_gender_check
      CHECK (gender IS NULL OR gender IN ('Male', 'Female', 'Other'));
  END IF;
END $$;

-- OPD Visits & Doctor Consultation Queue
CREATE TABLE IF NOT EXISTS public.visits (
  id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  visit_number        TEXT NOT NULL UNIQUE,
  patient_id          UUID NOT NULL,
  doctor_id           UUID,
  token_number        INT NOT NULL DEFAULT 1,
  status              TEXT NOT NULL DEFAULT 'waiting', -- waiting, in_consultation, completed
  follow_up_date      DATE,
  instructions        TEXT,
  version             INT DEFAULT 1,
  deleted_at          TIMESTAMPTZ,
  created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE IF EXISTS public.visits ADD COLUMN IF NOT EXISTS version INT DEFAULT 1;
ALTER TABLE IF EXISTS public.visits ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ;

-- Prescriptions
CREATE TABLE IF NOT EXISTS public.prescriptions (
  id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  visit_id            UUID,
  doctor_id           UUID,
  patient_id          UUID,
  notes               TEXT,
  uaid                TEXT,
  stay_day_number     INT,
  version             INT DEFAULT 1,
  deleted_at          TIMESTAMPTZ,
  created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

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
ALTER TABLE IF EXISTS public.prescriptions ADD COLUMN IF NOT EXISTS version INT DEFAULT 1;
ALTER TABLE IF EXISTS public.prescriptions ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ;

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

-- Prescription Items (Medicine Details)
CREATE TABLE IF NOT EXISTS public.prescription_items (
  id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  prescription_id     UUID NOT NULL,
  drug_id             UUID,
  drug_name           TEXT NOT NULL,
  dose_morning        BOOLEAN DEFAULT FALSE,
  dose_afternoon      BOOLEAN DEFAULT FALSE,
  dose_night          BOOLEAN DEFAULT FALSE,
  dose_relation       TEXT DEFAULT 'after_food',
  num_days            INT NOT NULL DEFAULT 1,
  quantity            INT,
  is_custom           BOOLEAN DEFAULT FALSE,
  item_type           TEXT,
  custom_unit         TEXT,
  version             INT DEFAULT 1,
  deleted_at          TIMESTAMPTZ,
  created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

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
ALTER TABLE IF EXISTS public.prescription_items ADD COLUMN IF NOT EXISTS version INT DEFAULT 1;
ALTER TABLE IF EXISTS public.prescription_items ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ;

-- Medicine Master & Verified Formulations (Prescription Engine V2)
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

CREATE TABLE IF NOT EXISTS public.patient_allergies (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  patient_id    UUID NOT NULL REFERENCES public.patients(id) ON DELETE CASCADE,
  allergen_name TEXT NOT NULL,
  reaction      TEXT,
  severity      TEXT NOT NULL DEFAULT 'moderate' CHECK (severity IN ('mild', 'moderate', 'severe')),
  status        TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'resolved')),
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

CREATE TABLE IF NOT EXISTS public.prescription_templates (
  id                    UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  doctor_id             UUID,
  name                  TEXT NOT NULL,
  template_type         TEXT NOT NULL DEFAULT 'prescription' CHECK (template_type IN ('prescription', 'advice', 'restriction')),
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

CREATE TABLE IF NOT EXISTS public.prescription_revisions (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  prescription_id UUID NOT NULL REFERENCES public.prescriptions(id) ON DELETE CASCADE,
  revision_number INT NOT NULL DEFAULT 1,
  action          TEXT NOT NULL CHECK (action IN ('created', 'updated_draft', 'reviewed', 'finalised', 'amended', 'cancelled')),
  reason          TEXT,
  snapshot        JSONB NOT NULL,
  actor_id        UUID,
  actor_name      TEXT,
  actor_role      TEXT,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Lab Test Orders
CREATE TABLE IF NOT EXISTS public.lab_test_orders (
  id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  prescription_id     UUID NOT NULL,
  test_name           TEXT NOT NULL,
  notes               TEXT,
  deleted_at          TIMESTAMPTZ,
  created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE IF EXISTS public.lab_test_orders ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ;

-- Wards & In-Patient Beds
CREATE TABLE IF NOT EXISTS public.wards (
  id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name                TEXT NOT NULL,
  floor               TEXT,
  total_beds          INT NOT NULL DEFAULT 1,
  price_per_day       NUMERIC DEFAULT 500,
  is_active           BOOLEAN DEFAULT TRUE,
  deleted_at          TIMESTAMPTZ,
  created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE IF EXISTS public.wards ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ;

CREATE TABLE IF NOT EXISTS public.beds (
  id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  ward_id             UUID NOT NULL,
  bed_number          TEXT NOT NULL,
  price_per_day       NUMERIC DEFAULT 500,
  is_occupied         BOOLEAN DEFAULT FALSE,
  is_active           BOOLEAN DEFAULT TRUE,
  deleted_at          TIMESTAMPTZ,
  created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE IF EXISTS public.beds ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ;

CREATE TABLE IF NOT EXISTS public.admissions (
  id                      UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  uaid                    TEXT NOT NULL UNIQUE,
  patient_id              UUID NOT NULL,
  doctor_id               UUID,
  bed_id                  UUID,
  diagnosis               TEXT,
  has_bp                  BOOLEAN DEFAULT FALSE,
  has_sugar               BOOLEAN DEFAULT FALSE,
  other_conditions        TEXT,
  admitted_at             TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  discharged_at           TIMESTAMPTZ,
  status                  TEXT NOT NULL DEFAULT 'admitted',
  provisional_diagnosis   TEXT,
  hours_per_day           INT DEFAULT 18,
  total_bed_charges       NUMERIC DEFAULT 0,
  total_pharmacy_charges  NUMERIC DEFAULT 0,
  total_lab_charges       NUMERIC DEFAULT 0,
  version                 INT DEFAULT 1,
  deleted_at              TIMESTAMPTZ,
  created_at              TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at              TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE IF EXISTS public.admissions ADD COLUMN IF NOT EXISTS diagnosis TEXT;
ALTER TABLE IF EXISTS public.admissions ADD COLUMN IF NOT EXISTS has_bp BOOLEAN DEFAULT FALSE;
ALTER TABLE IF EXISTS public.admissions ADD COLUMN IF NOT EXISTS has_sugar BOOLEAN DEFAULT FALSE;
ALTER TABLE IF EXISTS public.admissions ADD COLUMN IF NOT EXISTS other_conditions TEXT;
ALTER TABLE IF EXISTS public.admissions ADD COLUMN IF NOT EXISTS hours_per_day INT DEFAULT 18;
ALTER TABLE IF EXISTS public.admissions ADD COLUMN IF NOT EXISTS total_bed_charges NUMERIC DEFAULT 0;
ALTER TABLE IF EXISTS public.admissions ADD COLUMN IF NOT EXISTS total_pharmacy_charges NUMERIC DEFAULT 0;
ALTER TABLE IF EXISTS public.admissions ADD COLUMN IF NOT EXISTS total_lab_charges NUMERIC DEFAULT 0;
ALTER TABLE IF EXISTS public.admissions ADD COLUMN IF NOT EXISTS version INT DEFAULT 1;
ALTER TABLE IF EXISTS public.admissions ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ;

-- Hospital Settings
CREATE TABLE IF NOT EXISTS public.hospital_settings (
  id                      UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  hospital_name           TEXT NOT NULL DEFAULT 'RADHAKRISHNA HOSPITAL',
  tagline                 TEXT DEFAULT 'Excellence in Healthcare',
  hospital_logo_url       TEXT,
  address                 TEXT DEFAULT 'Ward No 10, N.R. Extension, Behind Municipal Park, Near Sri Rama Mandira, CHINTAMANI',
  phone                   TEXT DEFAULT '8618543336',
  email                   TEXT DEFAULT 'radhakrishnahospital9@gmail.com',
  registration_fee        NUMERIC DEFAULT 100,
  token_reset_hour        INT DEFAULT 0,
  ip_hours_per_day        INT DEFAULT 18,
  prescription_paper_size TEXT DEFAULT 'A4',
  prescription_header     TEXT DEFAULT '24 X 7 MATERNITY & EMERGENCY TRAUMA CARE',
  prescription_footer     TEXT DEFAULT 'Please follow the doctor advice.',
  default_printer         TEXT DEFAULT 'Reception Thermal Printer',
  schedule_h_action       TEXT DEFAULT 'warn',
  whatsapp_enabled        BOOLEAN DEFAULT TRUE,
  whatsapp_template       TEXT DEFAULT 'Namaste {patient_name}, your token at {hospital_name} is #{token}.',
  low_stock_days_warning  INT DEFAULT 7,
  expiry_days_warning     INT[] DEFAULT ARRAY[90, 60, 30],
  deleted_at              TIMESTAMPTZ,
  updated_at              TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE IF EXISTS public.hospital_settings ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ;

-- Audit Logs
CREATE TABLE IF NOT EXISTS public.audit_logs (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  table_name  TEXT NOT NULL,
  record_id   UUID,
  action      TEXT NOT NULL,
  user_id     UUID,
  user_role   TEXT,
  old_data    JSONB,
  new_data    JSONB,
  ip_address  TEXT,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Cross-Desk Follow-Up Reminders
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

DO $$
BEGIN
  ALTER TABLE public.hospital_settings ADD PRIMARY KEY (id);
EXCEPTION WHEN OTHERS THEN NULL;
END $$;

DO $$
BEGIN
  ALTER TABLE public.wards ADD PRIMARY KEY (id);
EXCEPTION WHEN OTHERS THEN NULL;
END $$;

DO $$
BEGIN
  ALTER TABLE public.beds ADD PRIMARY KEY (id);
EXCEPTION WHEN OTHERS THEN NULL;
END $$;

-- -----------------------------------------------------------------------------
-- 3. LOCK-FREE PERFORMANCE INDEXES
-- -----------------------------------------------------------------------------

-- Visits Queue & Status Lookups
CREATE INDEX IF NOT EXISTS idx_visits_status_token ON public.visits (status, token_number);
CREATE INDEX IF NOT EXISTS idx_visits_doctor_status ON public.visits (doctor_id, status);
CREATE INDEX IF NOT EXISTS idx_visits_patient_id ON public.visits (patient_id);
CREATE INDEX IF NOT EXISTS idx_visits_created_at ON public.visits (created_at DESC);

-- Prescriptions & Prescription Items
CREATE INDEX IF NOT EXISTS idx_prescriptions_visit_id ON public.prescriptions (visit_id);
CREATE INDEX IF NOT EXISTS idx_prescriptions_patient_id ON public.prescriptions (patient_id);
CREATE INDEX IF NOT EXISTS idx_prescriptions_doctor_id ON public.prescriptions (doctor_id);
CREATE INDEX IF NOT EXISTS idx_prescriptions_created_at ON public.prescriptions (created_at DESC);

CREATE INDEX IF NOT EXISTS idx_prescription_items_rx_id ON public.prescription_items (prescription_id);
CREATE INDEX IF NOT EXISTS idx_prescription_items_drug_id ON public.prescription_items (drug_id);

-- Patients Rapid Lookups
CREATE INDEX IF NOT EXISTS idx_patients_uhid ON public.patients (uhid);
CREATE INDEX IF NOT EXISTS idx_patients_phone ON public.patients (phone);
CREATE INDEX IF NOT EXISTS idx_patients_name ON public.patients (name);

-- IP Beds, Admissions & Follow-Up Reminders
CREATE INDEX IF NOT EXISTS idx_beds_ward_id ON public.beds (ward_id);
CREATE INDEX IF NOT EXISTS idx_admissions_status ON public.admissions (status, admitted_at DESC);
CREATE INDEX IF NOT EXISTS idx_admissions_patient_id ON public.admissions (patient_id);
CREATE INDEX IF NOT EXISTS idx_follow_up_reminders_status ON public.follow_up_reminders (status, updated_at DESC);

CREATE UNIQUE INDEX IF NOT EXISTS idx_prescriptions_rx_number_unique ON public.prescriptions (rx_number) WHERE rx_number IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS idx_prescriptions_idempotency_unique ON public.prescriptions (idempotency_key) WHERE idempotency_key IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_prescriptions_status_created ON public.prescriptions (status, created_at DESC) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_patient_allergies_patient ON public.patient_allergies (patient_id, status) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_prescription_revisions_rx ON public.prescription_revisions (prescription_id, revision_number DESC);
CREATE INDEX IF NOT EXISTS idx_medicine_formulations_form ON public.medicine_formulations (dosage_form, display_name) WHERE deleted_at IS NULL AND is_active = TRUE;
CREATE INDEX IF NOT EXISTS idx_prescription_templates_doctor ON public.prescription_templates (doctor_id, template_type) WHERE deleted_at IS NULL;

-- -----------------------------------------------------------------------------
-- 4. SEQUENCES & CONCURRENCY-SAFE GENERATORS
-- -----------------------------------------------------------------------------

CREATE SEQUENCE IF NOT EXISTS public.uhid_seq START WITH 1001;
CREATE SEQUENCE IF NOT EXISTS public.opd_visit_seq START WITH 1001;
CREATE SEQUENCE IF NOT EXISTS public.rx_number_seq START WITH 1001;

CREATE OR REPLACE FUNCTION public.generate_next_uhid()
RETURNS TEXT LANGUAGE sql AS $$
  SELECT 'H-' || LPAD(nextval('public.uhid_seq')::TEXT, 4, '0');
$$;

CREATE OR REPLACE FUNCTION public.generate_next_visit_number()
RETURNS TEXT LANGUAGE sql AS $$
  SELECT 'OPD-' || TO_CHAR(CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Kolkata', 'YYYYMMDD') || '-' || LPAD(nextval('public.opd_visit_seq')::TEXT, 4, '0');
$$;

CREATE OR REPLACE FUNCTION public.generate_next_rx_number()
RETURNS TEXT LANGUAGE sql AS $$
  SELECT 'RX-' || TO_CHAR(CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Kolkata', 'YYYYMMDD') || '-' || LPAD(nextval('public.rx_number_seq')::TEXT, 4, '0');
$$;

-- Advisory-Locked Daily Token Generator (Guarantees zero duplicate tokens across concurrent devices)
CREATE OR REPLACE FUNCTION public.generate_next_daily_token(
  p_doctor_id UUID,
  p_visit_date DATE DEFAULT (CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Kolkata')::DATE
)
RETURNS INT LANGUAGE plpgsql AS $$
DECLARE
  v_lock_key BIGINT;
  v_token INT;
BEGIN
  v_lock_key := ('x' || SUBSTR(MD5(COALESCE(p_doctor_id::TEXT, 'global') || p_visit_date::TEXT), 1, 15))::BIT(64)::BIGINT;
  PERFORM pg_advisory_xact_lock(v_lock_key);

  SELECT COALESCE(MAX(token_number), 0) + 1
  INTO v_token
  FROM public.visits
  WHERE (doctor_id = p_doctor_id OR (p_doctor_id IS NULL AND doctor_id IS NULL))
    AND (created_at AT TIME ZONE 'Asia/Kolkata')::DATE = p_visit_date
    AND deleted_at IS NULL;

  RETURN v_token;
END;
$$;

-- -----------------------------------------------------------------------------
-- 5. ATOMIC RPC TRANSACTIONS
-- -----------------------------------------------------------------------------

DROP FUNCTION IF EXISTS public.register_patient_and_visit_atomic(
  TEXT, INT, TEXT, UUID, TEXT, BOOLEAN, BOOLEAN, TEXT, TEXT
);

DROP FUNCTION IF EXISTS public.register_patient_and_visit_atomic(
  TEXT, INT, TEXT, UUID, TEXT, BOOLEAN, BOOLEAN, TEXT, TEXT, BOOLEAN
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
  p_force_new BOOLEAN DEFAULT FALSE,
  p_gender TEXT DEFAULT NULL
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
  v_clean_gender TEXT := NULLIF(TRIM(p_gender), '');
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
        gender = COALESCE(v_clean_gender, gender),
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
      id, uhid, name, age, gender, phone, blood_group, has_bp, has_sugar, other_conditions, version, created_at, updated_at
    ) VALUES (
      v_patient_id, v_uhid, TRIM(p_name), p_age, v_clean_gender, TRIM(p_phone), p_blood_group, p_has_bp, p_has_sugar, p_other_conditions, 1, NOW(), NOW()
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

-- Prescription Engine V2 Immutability Guard & Transactional Save RPC
CREATE OR REPLACE FUNCTION public.prevent_silent_finalised_rx_overwrite()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
  IF OLD.status = 'cancelled' AND NEW.deleted_at IS NULL AND NEW.status <> 'cancelled' THEN
    RAISE EXCEPTION 'Cancelled prescription (%) cannot be reactivated; create a new prescription instead.', OLD.id;
  END IF;

  IF OLD.status IN ('finalised', 'amended') AND NEW.deleted_at IS NULL THEN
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
    v_rx_id, v_rx_number, v_visit_id, v_doctor_id, v_patient_id, v_status,
    NULLIF(p_rx->>'diagnosis', ''), COALESCE(NULLIF(p_rx->>'diagnosis_type', ''), 'provisional'),
    NULLIF(p_rx->>'chief_complaints', ''), NULLIF(p_rx->>'medical_history', ''), NULLIF(p_rx->>'current_medications', ''),
    p_rx->'vitals', NULLIF(p_rx->>'clinical_examination', ''),
    COALESCE(NULLIF(p_rx->>'allergy_status', ''), 'not_recorded'), p_rx->'allergy_snapshot',
    NULLIF(p_rx->>'notes', ''), NULLIF(p_rx->>'activity_restrictions', ''), NULLIF(p_rx->>'additional_note', ''),
    CASE WHEN (p_rx->>'follow_up_date') ~ '^\d{4}-\d{2}-\d{2}' THEN SUBSTR(p_rx->>'follow_up_date', 1, 10)::DATE ELSE NULL END,
    NULLIF(p_rx->>'follow_up_instructions', ''),
    NULLIF(p_rx->>'uaid', ''), NULLIF(p_rx->>'stay_day_number', '')::INT,
    p_rx->'doctor_snapshot', p_rx->'patient_snapshot', p_rx->'clinical_warnings_acknowledged',
    NULLIF(p_rx->>'amendment_reason', ''), v_amended_from, v_idempotency,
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
      NULLIF(v_item->>'generic_name', ''), NULLIF(v_item->>'brand_name', ''), NULLIF(v_item->>'dosage_form', ''),
      NULLIF(v_item->>'strength_value', ''), NULLIF(v_item->>'strength_unit', ''),
      NULLIF(v_item->>'prescribed_dose', ''), NULLIF(v_item->>'dose_unit', ''), NULLIF(v_item->>'route', ''),
      NULLIF(v_item->>'frequency_type', ''), NULLIF(v_item->>'frequency_code', ''), NULLIF(v_item->>'frequency_label', ''),
      NULLIF(v_item->>'interval_hours', '')::INT,
      CASE WHEN jsonb_typeof(v_item->'specific_times') = 'array' THEN ARRAY(SELECT jsonb_array_elements_text(v_item->'specific_times')) ELSE '{}'::TEXT[] END,
      COALESCE((v_item->>'dose_morning')::BOOLEAN, FALSE), COALESCE((v_item->>'dose_afternoon')::BOOLEAN, FALSE),
      COALESCE((v_item->>'dose_evening')::BOOLEAN, FALSE), COALESCE((v_item->>'dose_night')::BOOLEAN, FALSE),
      COALESCE(NULLIF(v_item->>'dose_relation', ''), 'not_applicable'),
      NULLIF(v_item->>'food_relation', ''), NULLIF(v_item->>'food_custom_instruction', ''),
      COALESCE(NULLIF(v_item->>'num_days', '')::INT, 1),
      NULLIF(v_item->>'duration_value', '')::INT, NULLIF(v_item->>'duration_unit', ''),
      CASE WHEN (v_item->>'duration_until_date') ~ '^\d{4}-\d{2}-\d{2}' THEN SUBSTR(v_item->>'duration_until_date', 1, 10)::DATE ELSE NULL END,
      COALESCE((v_item->>'is_ongoing')::BOOLEAN, FALSE),
      NULLIF(v_item->>'application_site', ''), NULLIF(v_item->>'laterality', ''),
      COALESCE(NULLIF(v_item->>'quantity', '')::INT, 1),
      NULLIF(v_item->>'dispensing_quantity', '')::NUMERIC, NULLIF(v_item->>'dispensing_unit', ''),
      NULLIF(v_item->>'special_instructions', ''), NULLIF(v_item->>'prn_indication', ''), NULLIF(v_item->>'prn_max_daily', ''),
      CASE WHEN jsonb_typeof(v_item->'active_ingredients') = 'array' THEN ARRAY(SELECT jsonb_array_elements_text(v_item->'active_ingredients')) ELSE '{}'::TEXT[] END,
      v_item->'product_snapshot',
      COALESCE((v_item->>'is_custom')::BOOLEAN, FALSE), NULLIF(v_item->>'item_type', ''), NULLIF(v_item->>'custom_unit', ''), v_now
    );
    v_idx := v_idx + 1;
  END LOOP;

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

  SELECT COALESCE(MAX(revision_number), 0) + 1 INTO v_rev_num FROM public.prescription_revisions WHERE prescription_id = v_rx_id;
  INSERT INTO public.prescription_revisions (prescription_id, revision_number, action, reason, snapshot, actor_id, actor_name, actor_role, created_at)
  VALUES (
    v_rx_id, v_rev_num,
    CASE WHEN v_status = 'finalised' THEN 'finalised' WHEN v_status = 'reviewed' THEN 'reviewed' WHEN v_status = 'amended' THEN 'amended' WHEN v_rev_num = 1 THEN 'created' ELSE 'updated_draft' END,
    COALESCE(NULLIF(p_rx->>'amendment_reason', ''), NULLIF(p_rx->>'cancelled_reason', '')),
    jsonb_build_object('prescription', p_rx, 'items', v_items_arr, 'lab_tests', v_labs_arr, 'rx_number', v_rx_number),
    v_actor_id, NULLIF(p_actor->>'displayName', ''), NULLIF(p_actor->>'role', ''), v_now
  );

  IF v_status IN ('finalised', 'amended') AND v_visit_id IS NOT NULL THEN
    UPDATE public.visits
    SET status = 'completed',
        follow_up_date = COALESCE(CASE WHEN (p_rx->>'follow_up_date') ~ '^\d{4}-\d{2}-\d{2}' THEN SUBSTR(p_rx->>'follow_up_date', 1, 10)::DATE ELSE NULL END, follow_up_date),
        instructions = COALESCE(NULLIF(p_rx->>'notes', ''), instructions),
        updated_at = v_now
    WHERE id = v_visit_id;
  END IF;

  RETURN jsonb_build_object('prescription_id', v_rx_id, 'rx_number', v_rx_number, 'status', v_status, 'revision_number', v_rev_num, 'deduplicated', FALSE);
END;
$$;

-- -----------------------------------------------------------------------------
-- 6. DISABLE ROW LEVEL SECURITY (RLS) & GRANT ACCESS (PUBLISHABLE & SECRET KEYS)
-- -----------------------------------------------------------------------------
-- Publishable keys (`sb_publishable_...`) authenticate as `anon` (or `authenticated`).
-- Secret keys (`sb_secret_...`) authenticate as `service_role`.

ALTER TABLE public.user_profiles       DISABLE ROW LEVEL SECURITY;
ALTER TABLE public.doctors             DISABLE ROW LEVEL SECURITY;
ALTER TABLE public.patients            DISABLE ROW LEVEL SECURITY;
ALTER TABLE public.visits              DISABLE ROW LEVEL SECURITY;
ALTER TABLE public.prescriptions       DISABLE ROW LEVEL SECURITY;
ALTER TABLE public.prescription_items  DISABLE ROW LEVEL SECURITY;
ALTER TABLE public.lab_test_orders     DISABLE ROW LEVEL SECURITY;
ALTER TABLE public.wards               DISABLE ROW LEVEL SECURITY;
ALTER TABLE public.beds                DISABLE ROW LEVEL SECURITY;
ALTER TABLE public.admissions          DISABLE ROW LEVEL SECURITY;
ALTER TABLE public.hospital_settings   DISABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs          DISABLE ROW LEVEL SECURITY;
ALTER TABLE public.follow_up_reminders    DISABLE ROW LEVEL SECURITY;
ALTER TABLE public.medicine_master        DISABLE ROW LEVEL SECURITY;
ALTER TABLE public.medicine_formulations  DISABLE ROW LEVEL SECURITY;
ALTER TABLE public.patient_allergies      DISABLE ROW LEVEL SECURITY;
ALTER TABLE public.clinical_observations  DISABLE ROW LEVEL SECURITY;
ALTER TABLE public.prescription_templates DISABLE ROW LEVEL SECURITY;
ALTER TABLE public.prescription_revisions DISABLE ROW LEVEL SECURITY;

GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
GRANT ALL ON ALL TABLES IN SCHEMA public TO anon, authenticated, service_role;
GRANT ALL ON ALL SEQUENCES IN SCHEMA public TO anon, authenticated, service_role;
GRANT ALL ON ALL ROUTINES IN SCHEMA public TO anon, authenticated, service_role;

-- -----------------------------------------------------------------------------
-- 7. REALTIME PUBLICATION & REPLICA IDENTITY FULL
-- -----------------------------------------------------------------------------

DO $$
DECLARE
  v_table TEXT;
  v_tables TEXT[] := ARRAY[
    'visits',
    'patients',
    'prescriptions',
    'prescription_items',
    'lab_test_orders',
    'user_profiles',
    'doctors',
    'wards',
    'beds',
    'admissions',
    'hospital_settings',
    'follow_up_reminders',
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

-- -----------------------------------------------------------------------------
-- 8. LEGACY DATA CLEANUP & PORTAL ACCOUNT SEEDS
-- -----------------------------------------------------------------------------

-- Migrate legacy pharmacy visit statuses to completed
UPDATE public.visits
SET status = 'completed', updated_at = NOW()
WHERE status IN ('prescribed', 'dispensed');

-- Remove legacy pharmacist role accounts
DELETE FROM public.user_profiles WHERE role = 'pharmacist';
DO $$
BEGIN
  IF to_regclass('public.users') IS NOT NULL THEN
    EXECUTE 'DELETE FROM public.users WHERE role = ''pharmacist''';
  END IF;
END $$;

-- Delete legacy demo / test staff accounts
DELETE FROM public.user_profiles WHERE email IN (
  'admin@hospital.local',
  'doctor@hospital.local',
  'dr.priya@hospital.local',
  'reception@hospital.local'
) OR id IN (
  '11111111-1111-4111-a111-111111111111',
  '22222222-2222-4222-a222-222222222222',
  '33333333-3333-4333-a333-333333333333',
  '44444444-4444-4444-a444-444444444444'
);

-- Delete all extra/legacy doctor accounts & keep ONLY Dr. Pruthvesh R. (Doctor@RK)
UPDATE public.visits
SET doctor_id = '20000000-0000-4000-a000-000000000002'
WHERE doctor_id IS DISTINCT FROM '20000000-0000-4000-a000-000000000002';

UPDATE public.prescriptions
SET doctor_id = '20000000-0000-4000-a000-000000000002'
WHERE doctor_id IS DISTINCT FROM '20000000-0000-4000-a000-000000000002';

UPDATE public.admissions
SET doctor_id = '20000000-0000-4000-a000-000000000002'
WHERE doctor_id IS DISTINCT FROM '20000000-0000-4000-a000-000000000002';

DELETE FROM public.doctors
WHERE id <> '20000000-0000-4000-a000-000000000002';

DELETE FROM public.user_profiles
WHERE role = 'doctor' AND id <> '20000000-0000-4000-a000-000000000002';

-- Delete legacy demo beds & wards
DELETE FROM public.beds WHERE id IN (
  'b0000001-0000-0000-0000-000000000001',
  'b0000002-0000-0000-0000-000000000001',
  'b0000003-0000-0000-0000-000000000001',
  'b0000004-0000-0000-0000-000000000001',
  'b0000005-0000-0000-0000-000000000001',
  'b0000006-0000-0000-0000-000000000002',
  'b0000007-0000-0000-0000-000000000002',
  'b0000008-0000-0000-0000-000000000002',
  'b0000009-0000-0000-0000-000000000003',
  'b0000010-0000-0000-0000-000000000003'
);

DELETE FROM public.wards WHERE id IN (
  'e0000001-0000-0000-0000-000000000001',
  'e0000002-0000-0000-0000-000000000002',
  'e0000003-0000-0000-0000-000000000003'
);

-- Seed standard Single-Login Hospital Portal Accounts (Receptionist & Doctor)
INSERT INTO public.user_profiles (
  id, email, password, full_name, role, is_active, consultation_fee, created_at, updated_at
) VALUES (
  '10000000-0000-4000-a000-000000000001',
  'RKHOSPITAL',
  'RK@26-1203',
  'RK Hospital Reception',
  'receptionist',
  TRUE,
  0,
  NOW(),
  NOW()
) ON CONFLICT (id) DO UPDATE SET
  email = EXCLUDED.email,
  password = EXCLUDED.password,
  full_name = EXCLUDED.full_name,
  role = EXCLUDED.role,
  is_active = TRUE,
  deleted_at = NULL,
  updated_at = NOW();

INSERT INTO public.user_profiles (
  id, email, password, full_name, role, specialization, consultation_room, consultation_fee, opd_timings, is_active, created_at, updated_at
) VALUES (
  '20000000-0000-4000-a000-000000000002',
  'Doctor@RK',
  'RK@1243',
  'Dr. Pruthvesh R.',
  'doctor',
  'Trauma & Joint Replacement Surgeon',
  'OPD Room 1',
  500,
  '09:00 AM - 01:00 PM',
  TRUE,
  NOW(),
  NOW()
) ON CONFLICT (id) DO UPDATE SET
  email = EXCLUDED.email,
  password = EXCLUDED.password,
  full_name = EXCLUDED.full_name,
  role = EXCLUDED.role,
  specialization = EXCLUDED.specialization,
  consultation_room = COALESCE(public.user_profiles.consultation_room, EXCLUDED.consultation_room),
  is_active = TRUE,
  deleted_at = NULL,
  updated_at = NOW();

INSERT INTO public.doctors (
  id, user_id, full_name, specialization, consultation_room, consultation_fee, opd_timings, is_available, created_at, updated_at
) VALUES (
  '20000000-0000-4000-a000-000000000002',
  '20000000-0000-4000-a000-000000000002',
  'Dr. Pruthvesh R.',
  'Trauma & Joint Replacement Surgeon',
  'OPD Room 1',
  500,
  '09:00 AM - 01:00 PM',
  TRUE,
  NOW(),
  NOW()
) ON CONFLICT (id) DO UPDATE SET
  user_id = EXCLUDED.user_id,
  full_name = EXCLUDED.full_name,
  specialization = EXCLUDED.specialization,
  is_available = TRUE,
  deleted_at = NULL,
  updated_at = NOW();

UPDATE public.hospital_settings
SET address = 'Ward No 10, N.R. Extension, Behind Municipal Park, Near Sri Rama Mandira, CHINTAMANI',
    phone = '8618543336',
    email = 'radhakrishnahospital9@gmail.com',
    prescription_header = '24 X 7 MATERNITY & EMERGENCY TRAUMA CARE',
    updated_at = NOW()
WHERE address IS NULL
   OR address ILIKE '%Healthcare Road%'
   OR address ILIKE '%Bengaluru%'
   OR address ILIKE '%560001%'
   OR phone = '080-23456789'
   OR email = 'contact@radhakrishnahospital.com';

NOTIFY pgrst, 'reload schema';

-- Verification
SELECT 'RADHAKRISHNA HOSPITAL: Single Consolidated Schema Active' AS result;
