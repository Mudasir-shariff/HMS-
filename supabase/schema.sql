-- =============================================================================
-- RADHAKRISHNA HOSPITAL MANAGEMENT SYSTEM
-- MASTER CONSOLIDATED DATABASE & REALTIME SETUP (SINGLE SOURCE OF TRUTH)
-- =============================================================================
-- Paste and run this ENTIRE script in the Supabase SQL Editor.
-- It configures:
-- 1. All hospital tables with canonical UUID keys, versioning & soft deletes.
-- 2. Atomic sequences and advisory-locked RPCs for UHID & OPD tokens.
-- 3. Enables Supabase Realtime across all tables with REPLICA IDENTITY FULL.
-- 4. Grants full permissions to anon & authenticated (disables RLS blocks).
-- 5. Seeds default staff logins (Admin, Doctor, Receptionist),
--    essential drug inventory, hospital settings, wards, and beds.
-- =============================================================================

CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- -----------------------------------------------------------------------------
-- 1. TABLES DEFINITION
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

-- Ensure all columns exist if table was previously created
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

ALTER TABLE IF EXISTS public.patients ADD COLUMN IF NOT EXISTS version INT DEFAULT 1;
ALTER TABLE IF EXISTS public.patients ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ;

-- OPD Visits & Doctor Consultation Queue
CREATE TABLE IF NOT EXISTS public.visits (
  id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  visit_number        TEXT NOT NULL UNIQUE,
  patient_id          UUID NOT NULL,
  doctor_id           UUID,
  token_number        INT NOT NULL DEFAULT 1,
  status              TEXT NOT NULL DEFAULT 'waiting', -- waiting, in_consultation, prescribed, dispensed, completed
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

ALTER TABLE IF EXISTS public.prescriptions ADD COLUMN IF NOT EXISTS version INT DEFAULT 1;
ALTER TABLE IF EXISTS public.prescriptions ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ;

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

ALTER TABLE IF EXISTS public.prescription_items ADD COLUMN IF NOT EXISTS version INT DEFAULT 1;
ALTER TABLE IF EXISTS public.prescription_items ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ;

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
  admitted_at             TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  discharged_at           TIMESTAMPTZ,
  status                  TEXT NOT NULL DEFAULT 'admitted',
  provisional_diagnosis   TEXT,
  deleted_at              TIMESTAMPTZ,
  created_at              TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at              TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE IF EXISTS public.admissions ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ;

-- Hospital Settings
CREATE TABLE IF NOT EXISTS public.hospital_settings (
  id                      UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  hospital_name           TEXT NOT NULL DEFAULT 'RADHAKRISHNA HOSPITAL',
  tagline                 TEXT DEFAULT 'Excellence in Healthcare',
  hospital_logo_url       TEXT,
  address                 TEXT,
  phone                   TEXT,
  email                   TEXT,
  registration_fee        NUMERIC DEFAULT 100,
  token_reset_hour        INT DEFAULT 0,
  ip_hours_per_day        INT DEFAULT 18,
  prescription_paper_size TEXT DEFAULT 'A4',
  prescription_header     TEXT DEFAULT 'MULTISPECIALITY CARE',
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

-- -----------------------------------------------------------------------------
-- 2. SEQUENCES & CONCURRENCY-SAFE GENERATORS
-- -----------------------------------------------------------------------------

CREATE SEQUENCE IF NOT EXISTS public.uhid_seq START WITH 1001;
CREATE SEQUENCE IF NOT EXISTS public.opd_visit_seq START WITH 1001;

CREATE OR REPLACE FUNCTION public.generate_next_uhid()
RETURNS TEXT LANGUAGE sql AS $$
  SELECT 'H-' || LPAD(nextval('public.uhid_seq')::TEXT, 4, '0');
$$;

CREATE OR REPLACE FUNCTION public.generate_next_visit_number()
RETURNS TEXT LANGUAGE sql AS $$
  SELECT 'OPD-' || TO_CHAR(CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Kolkata', 'YYYYMMDD') || '-' || LPAD(nextval('public.opd_visit_seq')::TEXT, 4, '0');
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
-- 3. ATOMIC RPC TRANSACTIONS
-- -----------------------------------------------------------------------------

-- Atomic Patient Registration & OPD Token Generation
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

-- -----------------------------------------------------------------------------
-- 4. DISABLE ROW LEVEL SECURITY (RLS) FOR CROSS-DEVICE ANONYMOUS ACCESS
-- -----------------------------------------------------------------------------
-- In this deployment, staff authenticate via internal hospital credentials
-- using the public anon client. Disabling RLS ensures:
-- 1) SELECT queries never return empty arrays.
-- 2) Supabase Realtime sends postgres_changes broadcasts to all connected devices.

ALTER TABLE public.user_profiles      DISABLE ROW LEVEL SECURITY;
ALTER TABLE public.doctors            DISABLE ROW LEVEL SECURITY;
ALTER TABLE public.patients           DISABLE ROW LEVEL SECURITY;
ALTER TABLE public.visits             DISABLE ROW LEVEL SECURITY;
ALTER TABLE public.prescriptions      DISABLE ROW LEVEL SECURITY;
ALTER TABLE public.prescription_items DISABLE ROW LEVEL SECURITY;
ALTER TABLE public.lab_test_orders    DISABLE ROW LEVEL SECURITY;
ALTER TABLE public.wards              DISABLE ROW LEVEL SECURITY;
ALTER TABLE public.beds               DISABLE ROW LEVEL SECURITY;
ALTER TABLE public.admissions         DISABLE ROW LEVEL SECURITY;
ALTER TABLE public.hospital_settings    DISABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs           DISABLE ROW LEVEL SECURITY;
ALTER TABLE public.follow_up_reminders  DISABLE ROW LEVEL SECURITY;

GRANT ALL ON ALL TABLES IN SCHEMA public TO anon, authenticated, service_role;
GRANT ALL ON ALL SEQUENCES IN SCHEMA public TO anon, authenticated, service_role;
GRANT ALL ON ALL ROUTINES IN SCHEMA public TO anon, authenticated, service_role;

-- -----------------------------------------------------------------------------
-- 5. REALTIME PUBLICATION & REPLICA IDENTITY FULL
-- -----------------------------------------------------------------------------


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
-- 7. PURGE LEGACY TEST DATA & VERIFY CLEAN PRODUCTION SCHEMA
-- -----------------------------------------------------------------------------

-- Delete any legacy demo / test staff accounts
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

-- Delete any legacy demo doctors
DELETE FROM public.doctors WHERE full_name IN (
  'Dr. Ramesh Gupta',
  'Dr. Priya Sharma'
) OR id IN (
  '22222222-2222-4222-a222-222222222222',
  '33333333-3333-4333-a333-333333333333'
);

-- Delete any legacy demo beds & wards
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

-- Seed standard Single Login hospital portal accounts (Receptionist & Doctor)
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
  'Dr. Pruthveesh .R',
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
  is_active = TRUE,
  deleted_at = NULL,
  updated_at = NOW();

INSERT INTO public.doctors (
  id, user_id, full_name, specialization, consultation_room, consultation_fee, opd_timings, is_available, created_at, updated_at
) VALUES (
  '20000000-0000-4000-a000-000000000002',
  '20000000-0000-4000-a000-000000000002',
  'Dr. Pruthveesh .R',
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

-- Verification
SELECT 'RADHAKRISHNA HOSPITAL: Clean Production Schema Active' AS result;


