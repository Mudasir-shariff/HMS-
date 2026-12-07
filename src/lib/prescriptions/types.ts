export const DOSAGE_FORM_CATEGORIES = [
  'tablet',
  'capsule',
  'syrup',
  'oral_suspension',
  'injection',
  'inhaler',
  'nebulisation',
  'eye_drops',
  'ear_drops',
  'nasal_drops',
  'nasal_spray',
  'cream',
  'gel',
  'ointment',
  'powder',
  'sachet',
  'patch',
  'suppository',
  'other',
] as const;

export type DosageFormCategory = (typeof DOSAGE_FORM_CATEGORIES)[number];

/**
 * Active dosage-form categories present in the clinic's original formulary
 * plus `other` for custom medication entries.
 */
export const CLINIC_DOSAGE_FORM_CATEGORIES: DosageFormCategory[] = [
  'tablet',
  'capsule',
  'syrup',
  'injection',
  'inhaler',
  'sachet',
  'other',
];

export const FOOD_RELATION_OPTIONS = [
  'before_food',
  'after_food',
  'with_food',
  'empty_stomach',
  'independent',
  'custom',
  'not_applicable',
] as const;

export type StructuredFoodRelation = (typeof FOOD_RELATION_OPTIONS)[number];

export const FREQUENCY_TYPES = [
  'daily_slots',
  'interval',
  'specific_times',
  'single_dose',
  'as_needed',
  'custom',
] as const;

export type FrequencyType = (typeof FREQUENCY_TYPES)[number];

export const DURATION_UNITS = [
  'days',
  'weeks',
  'months',
  'single_dose',
  'ongoing',
  'until_date',
] as const;

export type DurationUnit = (typeof DURATION_UNITS)[number];

export type LateralityOption = 'left' | 'right' | 'both' | 'not_applicable';

export type PrescriptionLifecycleStatus =
  | 'draft'
  | 'reviewed'
  | 'finalised'
  | 'amended'
  | 'cancelled';

export type AllergyStatus = 'not_recorded' | 'no_known_allergies' | 'documented';

export type DiagnosisType = 'provisional' | 'confirmed';

export interface PatientAllergyRecord {
  id: string;
  patient_id: string;
  allergen_name: string;
  reaction?: string;
  severity: 'mild' | 'moderate' | 'severe';
  status: 'active' | 'resolved';
  recorded_by?: string;
  recorded_name?: string;
  created_at: string;
}

export interface VitalsData {
  bp?: string;
  pulse?: string;
  temperature?: string;
  spo2?: string;
  weight?: string;
  rbs?: string;
}

export interface VerifiedMedicineProduct {
  id: string;
  genericName: string;
  brandName?: string;
  displayName: string;
  dosageForm: DosageFormCategory;
  strengthValue?: string;
  strengthUnit?: string;
  volumeValue?: string;
  volumeUnit?: string;
  packUnit?: string;
  activeIngredients: string[];
  allowedRoutes: string[];
  allowedFoodRelations: StructuredFoodRelation[];
  drugClass?: string;
  contraindicationNote?: string;
  maxDailyNote?: string;
  isVerified: boolean;
  isCustomDb?: boolean;
}

export interface StructuredMedicationItem {
  id: string;
  sortOrder: number;
  drugId?: string;
  genericName: string;
  brandName?: string;
  displayName: string;
  dosageForm: DosageFormCategory;
  strengthValue?: string;
  strengthUnit?: string;
  volumeValue?: string;
  volumeUnit?: string;
  formulationNote?: string;
  prescribedDose: string;
  doseUnit: string;
  route: string;
  frequencyType: FrequencyType;
  morning: boolean;
  afternoon: boolean;
  evening: boolean;
  night: boolean;
  intervalHours?: number;
  specificTimes?: string[];
  customFrequencyText?: string;
  prnIndication?: string;
  prnMaxDaily?: string;
  foodRelation: StructuredFoodRelation;
  foodCustomInstruction?: string;
  durationValue?: number;
  durationUnit: DurationUnit;
  durationUntilDate?: string;
  isOngoing?: boolean;
  applicationSite?: string;
  replacementInterval?: string;
  preparationInstructions?: string;
  laterality?: LateralityOption;
  dispensingQuantity?: number;
  dispensingUnit?: string;
  specialInstructions?: string;
  activeIngredients: string[];
  allowedRoutes?: string[];
  allowedFoodRelations?: StructuredFoodRelation[];
  isCustom: boolean;
  isVerified: boolean;
  needsReview?: boolean;
  productSnapshot?: Record<string, unknown>;
}

export interface DoctorSnapshot {
  id: string;
  fullName: string;
  qualification?: string;
  specialization?: string;
  regNumber?: string;
  consultationRoom?: string;
  phone?: string;
}

export interface PatientSnapshot {
  id: string;
  uhid: string;
  name: string;
  age: number;
  gender?: string;
  phone?: string;
  bloodGroup?: string;
}

export interface ClinicalWarningOverride {
  code: string;
  message: string;
  overrideReason?: string;
  acknowledgedAt: string;
}

export interface ClinicalValidationIssue {
  code: string;
  severity: 'error' | 'warning';
  field?: string;
  itemId?: string;
  itemName?: string;
  message: string;
  actionHint?: string;
}

export interface ClinicalValidationResult {
  validForFinalise: boolean;
  errors: ClinicalValidationIssue[];
  warnings: ClinicalValidationIssue[];
}

export interface StructuredPrescriptionPayload {
  id?: string;
  rxNumber?: string;
  visitId?: string;
  patientId: string;
  doctorId: string;
  uaid?: string;
  stayDayNumber?: number;
  status: PrescriptionLifecycleStatus;
  chiefComplaints?: string;
  medicalHistory?: string;
  currentMedications?: string;
  vitals?: VitalsData;
  clinicalExamination?: string;
  diagnosis?: string;
  diagnosisType: DiagnosisType;
  allergyStatus: AllergyStatus;
  allergies: PatientAllergyRecord[];
  items: StructuredMedicationItem[];
  labTests: string[];
  advice?: string;
  activityRestrictions?: string;
  additionalNote?: string;
  followUpDate?: string;
  followUpInstructions?: string;
  stampAvoid?: boolean;
  stampNoMassage?: boolean;
  stampAllergyAlert?: boolean;
  clinicalWarningsAcknowledged?: ClinicalWarningOverride[];
  amendmentReason?: string;
  amendedFromId?: string;
  cancelledReason?: string;
  idempotencyKey?: string;
  doctorSnapshot: DoctorSnapshot;
  patientSnapshot: PatientSnapshot;
}

export interface PrescriptionRevisionRecord {
  id: string;
  prescription_id: string;
  revision_number: number;
  action: 'created' | 'updated_draft' | 'reviewed' | 'finalised' | 'amended' | 'cancelled';
  reason?: string;
  snapshot: Record<string, unknown>;
  actor_id?: string;
  actor_name?: string;
  actor_role?: string;
  created_at: string;
}

export interface PrescriptionTemplateRecord {
  id: string;
  doctor_id?: string;
  name: string;
  template_type: 'prescription' | 'advice' | 'restriction';
  diagnosis?: string;
  diagnosis_type?: DiagnosisType;
  advice?: string;
  activity_restrictions?: string;
  items_snapshot: StructuredMedicationItem[];
  lab_tests: string[];
  is_shared: boolean;
  created_at: string;
}
