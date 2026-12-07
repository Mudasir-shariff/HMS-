/* ──────────────────────────────────────────────────────────────
   Database types for the Hospital Management System
   These mirror the Supabase/Postgres schema.
   ────────────────────────────────────────────────────────────── */

// ── Enums ──

export type UserRole = 'admin' | 'receptionist' | 'doctor';

export type VisitStatus =
  | 'waiting'       // in doctor queue
  | 'in_consultation'
  | 'completed'
  | 'prescribed'    // legacy fallback
  | 'dispensed';    // legacy fallback

export type DoseTime = 'morning' | 'afternoon' | 'night';
export type DoseRelation = 'before_food' | 'after_food';

export type IPStatus = 'admitted' | 'discharged';

export type FollowUpReminderStatus =
  | 'pending'
  | 'sent'
  | 'confirmed'
  | 'rescheduled'
  | 'cancelled';

export interface FollowUpReminder {
  visit_id: string;
  status: FollowUpReminderStatus;
  opened_at?: string | null;
  sent_at?: string | null;
  confirmed_at?: string | null;
  notes?: string | null;
  updated_by?: string | null;
  updated_at: string;
}

// ── Core tables ──

export interface User {
  id: string;
  email: string;
  full_name: string;
  role: UserRole;
  phone?: string;
  specialization?: string;
  consultation_room?: string;
  consultation_fee?: number;
  opd_timings?: string;
  is_active: boolean;
  created_at: string;
  password?: string;
}

export type UserAccount = User;

export interface Doctor {
  id: string;
  user_id: string;
  full_name?: string;
  specialization?: string;
  qualification?: string;
  reg_number?: string;
  phone?: string;
  consultation_room?: string;
  consultation_fee?: number;
  opd_timings?: string;
  is_available: boolean;
  created_at: string;
  // joined
  user?: User;
}

export type PatientGender = 'Male' | 'Female' | 'Other';

export interface Patient {
  id: string;
  uhid: string;             // Unique Hospital ID — permanent
  name: string;
  age: number;
  gender?: PatientGender;
  phone: string;
  blood_group?: string;
  allergy_status?: 'not_recorded' | 'no_known_allergies' | 'documented';
  has_bp: boolean;
  has_sugar: boolean;
  other_conditions?: string;
  is_deleted?: boolean;
  deleted_at?: string;
  created_at: string;
  updated_at: string;
}

export interface Visit {
  id: string;
  visit_number: string;     // Visit ID
  patient_id: string;
  doctor_id: string;
  token_number: number;
  status: VisitStatus;
  follow_up_date?: string;
  instructions?: string;
  created_at: string;
  updated_at: string;
  // joined
  patient?: Patient;
  doctor?: Doctor;
}

// ── Prescription ──

export interface Prescription {
  id: string;
  rx_number?: string;
  visit_id: string;
  doctor_id: string;
  patient_id: string;
  status?: 'draft' | 'reviewed' | 'finalised' | 'amended' | 'cancelled';
  diagnosis?: string;
  diagnosis_type?: 'provisional' | 'confirmed';
  chief_complaints?: string;
  medical_history?: string;
  current_medications?: string;
  vitals?: Record<string, string | undefined>;
  clinical_examination?: string;
  allergy_status?: 'not_recorded' | 'no_known_allergies' | 'documented';
  allergy_snapshot?: Array<Record<string, unknown>>;
  notes?: string;
  activity_restrictions?: string;
  additional_note?: string;
  follow_up_date?: string;
  follow_up_instructions?: string;
  doctor_snapshot?: Record<string, unknown>;
  patient_snapshot?: Record<string, unknown>;
  clinical_warnings_acknowledged?: Array<Record<string, unknown>>;
  amendment_reason?: string;
  amended_from_id?: string;
  cancelled_reason?: string;
  finalised_at?: string;
  reviewed_at?: string;
  uaid?: string;            // IP Unique Admission ID if IP prescription
  stay_day_number?: number; // IP Stay Day e.g. Day 2
  version?: number;
  created_at: string;
  updated_at?: string;
  // joined
  items?: PrescriptionItem[];
  lab_tests?: LabTestOrder[];
  visit?: Visit;
}

export interface PrescriptionItem {
  id: string;
  prescription_id: string;
  sort_order?: number;
  drug_id?: string;
  drug_name: string;
  generic_name?: string;
  brand_name?: string;
  dosage_form?: string;
  strength_value?: string;
  strength_unit?: string;
  prescribed_dose?: string;
  dose_unit?: string;
  route?: string;
  frequency_type?: string;
  frequency_code?: string;
  frequency_label?: string;
  interval_hours?: number;
  specific_times?: string[];
  dose_morning: boolean;
  dose_afternoon: boolean;
  dose_evening?: boolean;
  dose_night: boolean;
  dose_relation: DoseRelation;
  food_relation?: string;
  food_custom_instruction?: string;
  num_days: number;
  duration_value?: number;
  duration_unit?: string;
  duration_until_date?: string;
  is_ongoing?: boolean;
  application_site?: string;
  laterality?: string;
  quantity?: number;
  dispensing_quantity?: number;
  dispensing_unit?: string;
  special_instructions?: string;
  prn_indication?: string;
  prn_max_daily?: string;
  active_ingredients?: string[];
  product_snapshot?: Record<string, unknown>;
  is_custom?: boolean;
  item_type?: string;
  custom_unit?: string;
  created_at: string;
}

export interface LabTestOrder {
  id: string;
  prescription_id: string;
  test_name: string;
  notes?: string;
  created_at: string;
}

// ── IP (In-Patient) — v1.1 ──

export interface Ward {
  id: string;
  name: string;
  is_active: boolean;
  created_at: string;
}

export interface Bed {
  id: string;
  ward_id: string;
  bed_number: string;
  price_per_day: number;
  is_occupied: boolean;
  created_at: string;
  // joined
  ward?: Ward;
}

export interface Admission {
  id: string;
  uaid: string;              // Unique Admission ID
  patient_id: string;
  bed_id: string;
  doctor_id: string;
  diagnosis?: string;
  has_bp: boolean;
  has_sugar: boolean;
  other_conditions?: string;
  status: IPStatus;
  admitted_at: string;
  discharged_at?: string;
  hours_per_day: number;     // billing day length, default 18
  total_bed_charges: number;
  total_pharmacy_charges?: number;
  total_lab_charges: number;
  // joined
  patient?: Patient;
  bed?: Bed;
  doctor?: Doctor;
}

// ── Audit ──

export interface AuditLog {
  id: string;
  user_id?: string;
  user_name?: string;
  user_role?: string;
  action: string;
  table_name: string;
  record_id?: string;
  entity_type?: string;
  entity_id?: string;
  details?: string;
  old_values?: Record<string, unknown> | any;
  new_values?: Record<string, unknown> | any;
  old_data?: any;
  new_data?: any;
  ip_address?: string;
  created_at: string;
}

// ── Settings ──

export interface HospitalSettings {
  id: string;
  hospital_name: string;
  hospital_logo_url?: string;
  address?: string;
  phone?: string;
  email?: string;
  token_reset_hour: number;     // hour of day to reset tokens (0-23)
  ip_hours_per_day: number;     // default billing day length
  prescription_paper_size: 'A4' | 'A5' | 'thermal_80mm';
  prescription_header?: string;
  prescription_footer?: string;
  default_printer?: string;
  schedule_h_action?: 'warn' | 'block';
  whatsapp_enabled?: boolean;
  whatsapp_template?: string;
  low_stock_days_warning: number;
  expiry_days_warning: number[];  // e.g. [90, 60, 30]
  updated_at: string;
}

