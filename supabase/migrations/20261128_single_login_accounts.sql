-- ============================================================================
-- MIGRATION: SINGLE LOGIN HOSPITAL PORTAL ACCOUNTS
-- Configures standard Receptionist (RKHOSPITAL) & Doctor (Doctor@RK) accounts
-- ============================================================================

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
)
ON CONFLICT (id) DO UPDATE SET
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
)
ON CONFLICT (id) DO UPDATE SET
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
  'Dr. Pruthveesh .R',
  'Trauma & Joint Replacement Surgeon',
  'OPD Room 1',
  500,
  '09:00 AM - 01:00 PM',
  TRUE,
  NOW(),
  NOW()
)
ON CONFLICT (id) DO UPDATE SET
  user_id = EXCLUDED.user_id,
  full_name = EXCLUDED.full_name,
  specialization = EXCLUDED.specialization,
  is_available = TRUE,
  deleted_at = NULL,
  updated_at = NOW();
