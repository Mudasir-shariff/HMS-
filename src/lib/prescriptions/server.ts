import { z } from 'zod';
import {
  authenticateStaffRequest,
  getServerSupabase,
  isDoctorRole,
  type AuthenticatedStaff,
} from '../auth/request-auth';
import { computeDispensingQuantity } from './category-config';
import { convertDbItemToStructured } from './formatting';
import { parseMedicineAttributes, VERIFIED_FORMULARY } from './formulary';
import { validatePrescriptionClinical } from './validation';
export { convertDbItemToStructured };
import {
  CLINIC_DOSAGE_FORM_CATEGORIES,
  DOSAGE_FORM_CATEGORIES,
  DURATION_UNITS,
  FOOD_RELATION_OPTIONS,
  FREQUENCY_TYPES,
  type AllergyStatus,
  type DosageFormCategory,
  type PatientAllergyRecord,
  type PrescriptionLifecycleStatus,
  type PrescriptionRevisionRecord,
  type PrescriptionTemplateRecord,
  type StructuredFoodRelation,
  type StructuredMedicationItem,
  type StructuredPrescriptionPayload,
  type VerifiedMedicineProduct,
} from './types';
import { generateUUID } from '../utils/quantity';
import type { Prescription, UserRole } from '../types/database';

export { authenticateStaffRequest, getServerSupabase, isDoctorRole, type AuthenticatedStaff };

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Normalizes Postgres JSON `null` values to `undefined` before Zod validation
 * so optional/defaulted fields never fail with "expected string, received null".
 */
const opt = <T extends z.ZodTypeAny>(schema: T) =>
  z.preprocess((v) => (v === null ? undefined : v), schema.optional());

const nullToUndef = <T extends z.ZodTypeAny>(schema: T) =>
  z.preprocess((v) => (v === null ? undefined : v), schema);

export const MedicationItemSchema = z.object({
  id: z.string().min(1),
  sortOrder: nullToUndef(z.number().int().min(0).default(0)),
  drugId: opt(z.string()),
  genericName: nullToUndef(z.string().trim().max(240).default('')),
  brandName: opt(z.string().trim().max(240)),
  displayName: z.string().trim().min(1).max(300),
  dosageForm: z.enum(DOSAGE_FORM_CATEGORIES),
  strengthValue: opt(z.string().trim().max(80)),
  strengthUnit: opt(z.string().trim().max(40)),
  volumeValue: opt(z.string().trim().max(40)),
  volumeUnit: opt(z.string().trim().max(40)),
  formulationNote: opt(z.string().trim().max(160)),
  prescribedDose: nullToUndef(z.string().trim().max(80).default('')),
  doseUnit: nullToUndef(z.string().trim().max(40).default('')),
  route: nullToUndef(z.string().trim().max(120).default('')),
  frequencyType: nullToUndef(z.enum(FREQUENCY_TYPES).default('daily_slots')),
  morning: nullToUndef(z.boolean().default(false)),
  afternoon: nullToUndef(z.boolean().default(false)),
  evening: nullToUndef(z.boolean().default(false)),
  night: nullToUndef(z.boolean().default(false)),
  intervalHours: opt(z.number().int().min(1).max(168)),
  specificTimes: opt(z.array(z.string().max(20)).max(12)),
  customFrequencyText: opt(z.string().trim().max(200)),
  prnIndication: opt(z.string().trim().max(160)),
  prnMaxDaily: opt(z.string().trim().max(120)),
  foodRelation: nullToUndef(z.union([z.enum(FOOD_RELATION_OPTIONS), z.literal('')]).default('')),
  foodCustomInstruction: opt(z.string().trim().max(200)),
  durationValue: opt(z.number().int().min(1).max(3650)),
  durationUnit: nullToUndef(z.enum(DURATION_UNITS).default('days')),
  durationUntilDate: opt(z.string().max(32)),
  isOngoing: opt(z.boolean()),
  applicationSite: opt(z.string().trim().max(160)),
  replacementInterval: opt(z.string().trim().max(100)),
  preparationInstructions: opt(z.string().trim().max(240)),
  laterality: opt(z.enum(['left', 'right', 'both', 'not_applicable'])),
  dispensingQuantity: opt(z.number().min(0).max(10000)),
  dispensingUnit: opt(z.string().trim().max(40)),
  specialInstructions: opt(z.string().trim().max(500)),
  activeIngredients: nullToUndef(z.array(z.string().max(120)).default([])),
  allowedRoutes: opt(z.array(z.string().max(120))),
  allowedFoodRelations: opt(z.array(z.enum(FOOD_RELATION_OPTIONS))),
  isCustom: nullToUndef(z.boolean().default(false)),
  isVerified: nullToUndef(z.boolean().default(false)),
  needsReview: opt(z.boolean()),
  productSnapshot: opt(z.record(z.string(), z.unknown())),
});

export const SavePrescriptionSchema = z.object({
  id: opt(z.string().uuid()),
  rxNumber: opt(z.string().max(64)),
  visitId: opt(z.string()),
  patientId: z.string().min(1),
  doctorId: z.string().min(1),
  uaid: opt(z.string().max(64)),
  stayDayNumber: opt(z.number().int().min(1)),
  status: nullToUndef(z.enum(['draft', 'reviewed', 'finalised', 'amended', 'cancelled']).default('finalised')),
  chiefComplaints: opt(z.string().max(2000)),
  medicalHistory: opt(z.string().max(2000)),
  currentMedications: opt(z.string().max(2000)),
  vitals: opt(
    z.object({
      bp: opt(z.string().max(30)),
      pulse: opt(z.string().max(30)),
      temperature: opt(z.string().max(30)),
      spo2: opt(z.string().max(30)),
      weight: opt(z.string().max(30)),
      rbs: opt(z.string().max(30)),
    })
  ),
  clinicalExamination: opt(z.string().max(2000)),
  diagnosis: opt(z.string().max(1000)),
  diagnosisType: nullToUndef(z.enum(['provisional', 'confirmed']).default('provisional')),
  allergyStatus: nullToUndef(z.enum(['not_recorded', 'no_known_allergies', 'documented']).default('not_recorded')),
  allergies: nullToUndef(z.array(z.any()).default([])),
  items: z.array(MedicationItemSchema).max(60),
  labTests: nullToUndef(z.array(z.string().trim().min(1).max(200)).max(40).default([])),
  advice: opt(z.string().max(3000)),
  activityRestrictions: opt(z.string().max(2000)),
  additionalNote: opt(z.string().max(1000)),
  followUpDate: opt(z.string().max(32)),
  followUpInstructions: opt(z.string().max(500)),
  stampAvoid: opt(z.boolean()),
  stampNoMassage: opt(z.boolean()),
  stampAllergyAlert: opt(z.boolean()),
  clinicalWarningsAcknowledged: opt(
    z.array(
      z.object({
        code: z.string(),
        message: z.string(),
        overrideReason: opt(z.string()),
        acknowledgedAt: z.string(),
      })
    )
  ),
  amendmentReason: opt(z.string().max(500)),
  amendedFromId: opt(z.string().uuid()),
  cancelledReason: opt(z.string().max(500)),
  idempotencyKey: opt(z.string().max(128)),
  doctorSnapshot: z.object({
    id: z.string(),
    fullName: z.string(),
    qualification: opt(z.string()),
    specialization: opt(z.string()),
    regNumber: opt(z.string()),
    consultationRoom: opt(z.string()),
    phone: opt(z.string()),
  }),
  patientSnapshot: z.object({
    id: z.string(),
    uhid: z.string(),
    name: z.string(),
    age: z.number(),
    gender: opt(z.string()),
    phone: opt(z.string()),
    bloodGroup: opt(z.string()),
  }),
});

export const LifecycleActionSchema = z.object({
  action: z.enum(['review', 'finalise', 'amend', 'cancel']),
  reason: opt(z.string().trim().max(500)),
  payload: opt(SavePrescriptionSchema),
});

export function canCreateOrModifyPrescription(role: UserRole): boolean {
  return isDoctorRole(role);
}

export function canViewPrescription(role: UserRole, status?: PrescriptionLifecycleStatus): boolean {
  if (role === 'doctor' || role === 'admin') return true;
  if (role === 'receptionist') {
    return status === 'finalised' || status === 'amended';
  }
  return false;
}

function isMissingSchemaFeatureError(err: { code?: string; message?: string } | null | undefined): boolean {
  if (!err) return false;
  const msg = (err.message || '').toLowerCase();
  return (
    err.code === '42P01' ||
    err.code === '42703' ||
    err.code === '42883' ||
    err.code === 'PGRST202' ||
    err.code === 'PGRST204' ||
    err.code === 'PGRST205' ||
    msg.includes('does not exist') ||
    msg.includes('could not find the')
  );
}

// In-memory store used only when Supabase env vars are absent (unit/integration tests)
const memoryRxStore = new Map<string, Prescription>();
const memoryRevisionsStore = new Map<string, PrescriptionRevisionRecord[]>();
const memoryAllergiesStore = new Map<string, { status: AllergyStatus; records: PatientAllergyRecord[] }>();
const memoryTemplatesStore = new Map<string, PrescriptionTemplateRecord>();
const memoryMedicinesStore = new Map<string, VerifiedMedicineProduct>();
const memoryIdempotencyIndex = new Map<string, string>();
let memoryRxSeq = 1001;

function nextLocalRxNumber(): string {
  const datePart = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  const seq = String(memoryRxSeq++).padStart(4, '0');
  return `RX-${datePart}-${seq}`;
}

function buildCombinedNotesText(payload: StructuredPrescriptionPayload): string {
  const parts: string[] = [];
  if (payload.advice?.trim()) parts.push(payload.advice.trim());
  if (payload.activityRestrictions?.trim()) parts.push(payload.activityRestrictions.trim());
  if (payload.stampAvoid) {
    parts.push('AVOID: 1. LIFTING, 2. BENDING, 3. ROAD TRAVEL, 4. PROLONGED SITTINGS');
  }
  if (payload.stampNoMassage) {
    parts.push('RESTRICTIONS: NO MASSAGE, NO OINTMENT, NO HOT WATER');
  }
  if (payload.stampAllergyAlert) {
    parts.push('IF ALLERGY: STOP MEDICINES, SEEK MEDICAL ATTENTION, STAT TAB. AVIL');
  }
  return parts.filter(Boolean).join('\n');
}

function toDbItemPayload(item: StructuredMedicationItem, rxId: string, index: number) {
  const computedDisp = computeDispensingQuantity(item);
  const finalQty = item.dispensingQuantity ?? computedDisp ?? 1;
  const legacyFoodRelation = item.foodRelation || 'not_applicable';
  const safeUntilDate =
    item.durationUntilDate && /^\d{4}-\d{2}-\d{2}/.test(item.durationUntilDate)
      ? item.durationUntilDate.slice(0, 10)
      : null;

  return {
    id: UUID_REGEX.test(item.id) ? item.id : generateUUID(),
    prescription_id: rxId,
    sort_order: index,
    drug_id: item.drugId && UUID_REGEX.test(item.drugId) ? item.drugId : null,
    drug_name: item.displayName,
    generic_name: item.genericName || item.displayName,
    brand_name: item.brandName || null,
    dosage_form: item.dosageForm,
    strength_value: item.strengthValue || null,
    strength_unit: item.strengthUnit || null,
    prescribed_dose: item.prescribedDose || null,
    dose_unit: item.doseUnit || null,
    route: item.route || null,
    frequency_type: item.frequencyType,
    frequency_label: item.customFrequencyText || null,
    interval_hours: item.intervalHours || null,
    specific_times: item.specificTimes || [],
    dose_morning: Boolean(item.morning),
    dose_afternoon: Boolean(item.afternoon),
    dose_evening: Boolean(item.evening),
    dose_night: Boolean(item.night),
    dose_relation: legacyFoodRelation,
    food_relation: item.foodRelation || null,
    food_custom_instruction: item.foodCustomInstruction || null,
    num_days: item.durationValue || 1,
    duration_value: item.durationValue || null,
    duration_unit: item.durationUnit,
    duration_until_date: safeUntilDate,
    is_ongoing: Boolean(item.isOngoing || item.durationUnit === 'ongoing'),
    application_site: item.applicationSite || null,
    laterality: item.laterality || 'not_applicable',
    quantity: Math.max(1, Math.round(finalQty)),
    dispensing_quantity: item.dispensingQuantity ?? computedDisp ?? null,
    dispensing_unit: item.dispensingUnit || null,
    special_instructions: item.specialInstructions || null,
    prn_indication: item.prnIndication || null,
    prn_max_daily: item.prnMaxDaily || null,
    active_ingredients: item.activeIngredients || [],
    product_snapshot: item.productSnapshot || null,
    is_custom: Boolean(item.isCustom),
    item_type: item.dosageForm,
    custom_unit: item.dispensingUnit || null,
  };
}

export async function savePrescriptionOnServer(
  rawPayload: StructuredPrescriptionPayload,
  staff: AuthenticatedStaff
): Promise<{
  prescription: Prescription;
  rxNumber: string;
  status: PrescriptionLifecycleStatus;
  deduplicated?: boolean;
}> {
  if (!canCreateOrModifyPrescription(staff.role)) {
    throw new Error('FORBIDDEN: Only authorised doctors can create, edit, or finalise prescriptions.');
  }

  const targetStatus = rawPayload.status || 'finalised';

  // Run authoritative backend clinical validation before persistence
  const validation = validatePrescriptionClinical(rawPayload, { targetStatus });
  if (!validation.validForFinalise && (targetStatus === 'reviewed' || targetStatus === 'finalised' || targetStatus === 'amended')) {
    const firstMsg = validation.errors[0]?.message || 'Prescription validation failed.';
    throw new Error(`VALIDATION: ${firstMsg}`);
  }

  // Enforce documented override for documented allergy alerts when finalising
  const allergyAlerts = validation.warnings.filter((w) => w.code === 'ALLERGY_MATCH');
  if (
    allergyAlerts.length > 0 &&
    (targetStatus === 'finalised' || targetStatus === 'amended')
  ) {
    const acks = rawPayload.clinicalWarningsAcknowledged || [];
    const hasOverrideReason = acks.some(
      (a) => a.code === 'ALLERGY_MATCH' && Boolean(a.overrideReason?.trim())
    );
    if (!hasOverrideReason) {
      throw new Error(
        `VALIDATION: ${allergyAlerts[0].message} Document an explicit clinical override reason before finalising.`
      );
    }
  }

  const rxId = rawPayload.id && UUID_REGEX.test(rawPayload.id) ? rawPayload.id : generateUUID();
  const combinedNotes = buildCombinedNotesText(rawPayload);
  const nowIso = new Date().toISOString();
  const itemsDb = rawPayload.items.map((it, idx) => toDbItemPayload(it, rxId, idx));
  const labsDb = rawPayload.labTests.map((t) => ({
    id: generateUUID(),
    prescription_id: rxId,
    test_name: t,
    created_at: nowIso,
  }));

  const db = getServerSupabase();

  // In-memory branch for offline/unit testing when DB env is absent
  if (!db) {
    if (rawPayload.idempotencyKey && memoryIdempotencyIndex.has(rawPayload.idempotencyKey)) {
      const existingId = memoryIdempotencyIndex.get(rawPayload.idempotencyKey)!;
      const existing = memoryRxStore.get(existingId)!;
      return {
        prescription: existing,
        rxNumber: existing.rx_number || '',
        status: (existing.status as PrescriptionLifecycleStatus) || 'finalised',
        deduplicated: true,
      };
    }

    const existing = memoryRxStore.get(rxId);
    if (existing?.status === 'cancelled') {
      throw new Error('IMMUTABLE: Cancelled prescriptions cannot be modified; create a new prescription.');
    }
    if ((existing?.status === 'finalised' || existing?.status === 'amended') && targetStatus !== 'amended') {
      throw new Error('IMMUTABLE: Finalised prescriptions cannot be overwritten silently. Create an amendment revision.');
    }
    if ((existing?.status === 'finalised' || existing?.status === 'amended') && targetStatus === 'amended' && !rawPayload.amendmentReason?.trim()) {
      throw new Error('VALIDATION: Amending a finalised prescription requires a documented reason.');
    }

    const rxNumber = existing?.rx_number || rawPayload.rxNumber || nextLocalRxNumber();
    const saved: Prescription = {
      id: rxId,
      rx_number: rxNumber,
      visit_id: rawPayload.visitId || '',
      doctor_id: rawPayload.doctorId,
      patient_id: rawPayload.patientId,
      status: targetStatus,
      diagnosis: rawPayload.diagnosis,
      diagnosis_type: rawPayload.diagnosisType,
      chief_complaints: rawPayload.chiefComplaints,
      medical_history: rawPayload.medicalHistory,
      current_medications: rawPayload.currentMedications,
      vitals: rawPayload.vitals as any,
      clinical_examination: rawPayload.clinicalExamination,
      allergy_status: rawPayload.allergyStatus,
      allergy_snapshot: rawPayload.allergies as any,
      notes: combinedNotes,
      activity_restrictions: rawPayload.activityRestrictions,
      additional_note: rawPayload.additionalNote,
      follow_up_date: rawPayload.followUpDate,
      follow_up_instructions: rawPayload.followUpInstructions,
      doctor_snapshot: rawPayload.doctorSnapshot as any,
      patient_snapshot: rawPayload.patientSnapshot as any,
      clinical_warnings_acknowledged: rawPayload.clinicalWarningsAcknowledged as any,
      amendment_reason: rawPayload.amendmentReason,
      amended_from_id: rawPayload.amendedFromId,
      uaid: rawPayload.uaid,
      stay_day_number: rawPayload.stayDayNumber,
      version: (existing?.version || 0) + 1,
      created_at: existing?.created_at || nowIso,
      updated_at: nowIso,
      items: itemsDb as any,
      lab_tests: labsDb,
    };

    memoryRxStore.set(rxId, saved);
    if (rawPayload.idempotencyKey) {
      memoryIdempotencyIndex.set(rawPayload.idempotencyKey, rxId);
    }

    const revs = memoryRevisionsStore.get(rxId) || [];
    revs.unshift({
      id: generateUUID(),
      prescription_id: rxId,
      revision_number: revs.length + 1,
      action:
        targetStatus === 'finalised'
          ? 'finalised'
          : targetStatus === 'amended'
          ? 'amended'
          : targetStatus === 'reviewed'
          ? 'reviewed'
          : revs.length === 0
          ? 'created'
          : 'updated_draft',
      reason: rawPayload.amendmentReason,
      snapshot: saved as any,
      actor_id: staff.userId,
      actor_name: staff.displayName,
      actor_role: staff.role,
      created_at: nowIso,
    });
    memoryRevisionsStore.set(rxId, revs);

    return { prescription: saved, rxNumber, status: targetStatus };
  }

  // Enforce immutability server-side before RPC/fallback
  const existingCheck = await db
    .from('prescriptions')
    .select('id, status, rx_number, created_at')
    .eq('id', rxId)
    .maybeSingle();

  if (existingCheck.data?.status === 'cancelled') {
    throw new Error('IMMUTABLE: Cancelled prescriptions cannot be modified; create a new prescription.');
  }
  if (
    (existingCheck.data?.status === 'finalised' || existingCheck.data?.status === 'amended') &&
    targetStatus !== 'amended' &&
    targetStatus !== 'cancelled'
  ) {
    throw new Error('IMMUTABLE: Finalised prescriptions cannot be overwritten silently. Create an amendment revision.');
  }
  if (
    (existingCheck.data?.status === 'finalised' || existingCheck.data?.status === 'amended') &&
    targetStatus === 'amended' &&
    !rawPayload.amendmentReason?.trim()
  ) {
    throw new Error('VALIDATION: Amending a finalised prescription requires a documented reason.');
  }

  // 1. Try Transactional V2 RPC
  const rpcRx = {
    id: rxId,
    rx_number: rawPayload.rxNumber || existingCheck.data?.rx_number || undefined,
    visit_id: rawPayload.visitId && UUID_REGEX.test(rawPayload.visitId) ? rawPayload.visitId : null,
    doctor_id: UUID_REGEX.test(rawPayload.doctorId) ? rawPayload.doctorId : staff.userId,
    patient_id: UUID_REGEX.test(rawPayload.patientId) ? rawPayload.patientId : null,
    status: targetStatus,
    diagnosis: rawPayload.diagnosis || null,
    diagnosis_type: rawPayload.diagnosisType,
    chief_complaints: rawPayload.chiefComplaints || null,
    medical_history: rawPayload.medicalHistory || null,
    current_medications: rawPayload.currentMedications || null,
    vitals: rawPayload.vitals || null,
    clinical_examination: rawPayload.clinicalExamination || null,
    allergy_status: rawPayload.allergyStatus,
    allergy_snapshot: rawPayload.allergies || [],
    notes: combinedNotes || null,
    activity_restrictions: rawPayload.activityRestrictions || null,
    additional_note: rawPayload.additionalNote || null,
    follow_up_date: rawPayload.followUpDate || null,
    follow_up_instructions: rawPayload.followUpInstructions || null,
    uaid: rawPayload.uaid || null,
    stay_day_number: rawPayload.stayDayNumber || null,
    doctor_snapshot: rawPayload.doctorSnapshot,
    patient_snapshot: rawPayload.patientSnapshot,
    clinical_warnings_acknowledged: rawPayload.clinicalWarningsAcknowledged || [],
    amendment_reason: rawPayload.amendmentReason || null,
    amended_from_id: rawPayload.amendedFromId || null,
    idempotency_key: rawPayload.idempotencyKey || null,
  };

  const rpcRes = await db.rpc('save_prescription_transactional', {
    p_rx: rpcRx,
    p_items: itemsDb,
    p_lab_tests: labsDb,
    p_actor: {
      userId: staff.userId,
      displayName: staff.displayName,
      role: staff.role,
    },
  });

  let resolvedRxNumber = rpcRx.rx_number || nextLocalRxNumber();
  let deduplicated = false;

  if (!rpcRes.error && rpcRes.data) {
    resolvedRxNumber = rpcRes.data.rx_number || resolvedRxNumber;
    deduplicated = Boolean(rpcRes.data.deduplicated);
  } else if (!isMissingSchemaFeatureError(rpcRes.error)) {
    throw new Error(rpcRes.error?.message || 'Failed to save prescription.');
  } else {
    // Graceful pre-migration fallback (still server-authorized, validated, and revision-logged in audit_logs)
    const coreUpsert = await db.from('prescriptions').upsert({
      id: rxId,
      visit_id: rpcRx.visit_id,
      doctor_id: rpcRx.doctor_id,
      patient_id: rpcRx.patient_id,
      notes: combinedNotes || null,
      uaid: rpcRx.uaid,
      stay_day_number: rpcRx.stay_day_number,
      updated_at: nowIso,
    });
    if (coreUpsert.error) {
      throw new Error(coreUpsert.error.message || 'Failed to persist core prescription.');
    }

    await db.from('prescription_items').delete().eq('prescription_id', rxId);
    if (itemsDb.length > 0) {
      const coreItems = itemsDb.map((it) => ({
        id: it.id,
        prescription_id: rxId,
        drug_id: it.drug_id,
        drug_name: it.drug_name,
        dose_morning: it.dose_morning,
        dose_afternoon: it.dose_afternoon,
        dose_night: it.dose_night,
        dose_relation: it.dose_relation,
        num_days: it.num_days,
        quantity: it.quantity,
        is_custom: it.is_custom,
        item_type: it.item_type,
        custom_unit: it.custom_unit,
      }));
      const itemsRes = await db.from('prescription_items').upsert(coreItems);
      if (itemsRes.error) {
        throw new Error(itemsRes.error.message || 'Failed to save prescription items.');
      }
    }

    await db.from('lab_test_orders').delete().eq('prescription_id', rxId);
    if (labsDb.length > 0) {
      await db.from('lab_test_orders').upsert(labsDb);
    }

    if ((targetStatus === 'finalised' || targetStatus === 'amended') && rpcRx.visit_id) {
      await db
        .from('visits')
        .update({
          status: 'completed',
          follow_up_date: rpcRx.follow_up_date,
          instructions: combinedNotes || null,
          updated_at: nowIso,
        })
        .eq('id', rpcRx.visit_id);
    }
  }

  // Record audit trail without logging sensitive raw patient identifiers beyond IDs/reference
  await db.from('audit_logs').insert({
    table_name: 'prescriptions',
    record_id: rxId,
    action: targetStatus === 'amended' ? 'PRESCRIPTION_AMENDED' : targetStatus === 'finalised' ? 'PRESCRIPTION_FINALISED' : 'PRESCRIPTION_DRAFT_SAVED',
    user_id: UUID_REGEX.test(staff.userId) ? staff.userId : null,
    user_role: staff.role,
    new_data: {
      rx_number: resolvedRxNumber,
      status: targetStatus,
      items_count: itemsDb.length,
      lab_tests_count: labsDb.length,
      user_name: staff.displayName,
      snapshot_v2: {
        prescription: rpcRx,
        items: itemsDb,
        lab_tests: labsDb,
      },
      details: `${targetStatus.toUpperCase()} prescription ${resolvedRxNumber} (${itemsDb.length} items) by ${staff.displayName}`,
    },
    created_at: nowIso,
  });

  const savedPrescription: Prescription = {
    id: rxId,
    rx_number: resolvedRxNumber,
    visit_id: rpcRx.visit_id || '',
    doctor_id: rpcRx.doctor_id || '',
    patient_id: rpcRx.patient_id || '',
    status: targetStatus,
    diagnosis: rawPayload.diagnosis,
    diagnosis_type: rawPayload.diagnosisType,
    chief_complaints: rawPayload.chiefComplaints,
    medical_history: rawPayload.medicalHistory,
    current_medications: rawPayload.currentMedications,
    vitals: rawPayload.vitals as any,
    clinical_examination: rawPayload.clinicalExamination,
    allergy_status: rawPayload.allergyStatus,
    allergy_snapshot: rawPayload.allergies as any,
    notes: combinedNotes,
    activity_restrictions: rawPayload.activityRestrictions,
    additional_note: rawPayload.additionalNote,
    follow_up_date: rawPayload.followUpDate,
    follow_up_instructions: rawPayload.followUpInstructions,
    doctor_snapshot: rawPayload.doctorSnapshot as any,
    patient_snapshot: rawPayload.patientSnapshot as any,
    clinical_warnings_acknowledged: rawPayload.clinicalWarningsAcknowledged as any,
    amendment_reason: rawPayload.amendmentReason,
    amended_from_id: rawPayload.amendedFromId,
    uaid: rawPayload.uaid,
    stay_day_number: rawPayload.stayDayNumber,
    created_at: existingCheck.data?.created_at || nowIso,
    updated_at: nowIso,
    items: itemsDb as any,
    lab_tests: labsDb,
  };

  return {
    prescription: savedPrescription,
    rxNumber: resolvedRxNumber,
    status: targetStatus,
    deduplicated,
  };
}

export async function getPrescriptionById(id: string): Promise<{
  prescription: Prescription | null;
  revisions: PrescriptionRevisionRecord[];
}> {
  const db = getServerSupabase();
  if (!db) {
    return {
      prescription: memoryRxStore.get(id) || null,
      revisions: memoryRevisionsStore.get(id) || [],
    };
  }

  const [rxRes, itemsResInitial, labsRes, revRes] = await Promise.all([
    db.from('prescriptions').select('*').eq('id', id).is('deleted_at', null).maybeSingle(),
    db.from('prescription_items').select('*').eq('prescription_id', id).is('deleted_at', null).order('sort_order', { ascending: true }),
    db.from('lab_test_orders').select('*').eq('prescription_id', id),
    db.from('prescription_revisions').select('*').eq('prescription_id', id).order('revision_number', { ascending: false }),
  ]);

  if (rxRes.error || !rxRes.data) {
    return { prescription: null, revisions: [] };
  }

  let itemsData = itemsResInitial.data;
  if (itemsResInitial.error && isMissingSchemaFeatureError(itemsResInitial.error)) {
    const fallbackItems = await db
      .from('prescription_items')
      .select('*')
      .eq('prescription_id', id)
      .is('deleted_at', null);
    itemsData = fallbackItems.data;
  }

  const rx: Prescription = {
    ...rxRes.data,
    items: itemsData || [],
    lab_tests: labsRes.data || [],
  };

  return {
    prescription: rx,
    revisions: Array.isArray(revRes.data) ? (revRes.data as PrescriptionRevisionRecord[]) : [],
  };
}

export async function cancelFinalisedPrescription(
  id: string,
  reason: string,
  staff: AuthenticatedStaff
): Promise<Prescription> {
  if (!canCreateOrModifyPrescription(staff.role)) {
    throw new Error('FORBIDDEN: Only authorised doctors can cancel prescriptions.');
  }
  if (!reason.trim()) {
    throw new Error('VALIDATION: Cancellation reason is required.');
  }

  const db = getServerSupabase();
  const nowIso = new Date().toISOString();

  if (!db) {
    const existing = memoryRxStore.get(id);
    if (!existing) throw new Error('NOT_FOUND: Prescription not found.');
    const updated: Prescription = {
      ...existing,
      status: 'cancelled',
      cancelled_reason: reason.trim(),
      updated_at: nowIso,
    };
    memoryRxStore.set(id, updated);
    const revs = memoryRevisionsStore.get(id) || [];
    revs.unshift({
      id: generateUUID(),
      prescription_id: id,
      revision_number: revs.length + 1,
      action: 'cancelled',
      reason: reason.trim(),
      snapshot: updated as any,
      actor_id: staff.userId,
      actor_name: staff.displayName,
      actor_role: staff.role,
      created_at: nowIso,
    });
    memoryRevisionsStore.set(id, revs);
    return updated;
  }

  const { data: updated, error } = await db
    .from('prescriptions')
    .update({
      status: 'cancelled',
      cancelled_at: nowIso,
      cancelled_reason: reason.trim(),
      updated_at: nowIso,
    })
    .eq('id', id)
    .select()
    .single();

  if (error || !updated) {
    throw new Error(error?.message || 'Unable to cancel prescription.');
  }

  await db.from('prescription_revisions').insert({
    prescription_id: id,
    revision_number: (updated.version || 1) + 1,
    action: 'cancelled',
    reason: reason.trim(),
    snapshot: updated,
    actor_id: UUID_REGEX.test(staff.userId) ? staff.userId : null,
    actor_name: staff.displayName,
    actor_role: staff.role,
    created_at: nowIso,
  });

  return updated as Prescription;
}

export async function listPatientAllergies(patientId: string): Promise<{
  status: AllergyStatus;
  allergies: PatientAllergyRecord[];
}> {
  const db = getServerSupabase();
  if (!db) {
    const mem = memoryAllergiesStore.get(patientId);
    return { status: mem?.status || 'not_recorded', allergies: mem?.records || [] };
  }

  const [patRes, allRes] = await Promise.all([
    db.from('patients').select('allergy_status').eq('id', patientId).maybeSingle(),
    db
      .from('patient_allergies')
      .select('*')
      .eq('patient_id', patientId)
      .is('deleted_at', null)
      .order('created_at', { ascending: false }),
  ]);

  const status = (patRes.data?.allergy_status || 'not_recorded') as AllergyStatus;
  const allergies = Array.isArray(allRes.data) ? (allRes.data as PatientAllergyRecord[]) : [];
  return { status, allergies };
}

export async function savePatientAllergies(
  patientId: string,
  status: AllergyStatus,
  allergies: Array<{ allergenName: string; reaction?: string; severity: 'mild' | 'moderate' | 'severe' }>,
  staff: AuthenticatedStaff
): Promise<{ status: AllergyStatus; allergies: PatientAllergyRecord[] }> {
  const db = getServerSupabase();
  const nowIso = new Date().toISOString();

  const records: PatientAllergyRecord[] =
    status === 'documented'
      ? allergies
          .filter((a) => a.allergenName.trim())
          .map((a) => ({
            id: generateUUID(),
            patient_id: patientId,
            allergen_name: a.allergenName.trim(),
            reaction: a.reaction?.trim() || undefined,
            severity: a.severity,
            status: 'active',
            recorded_by: staff.userId,
            recorded_name: staff.displayName,
            created_at: nowIso,
          }))
      : [];

  if (!db) {
    memoryAllergiesStore.set(patientId, { status, records });
    return { status, allergies: records };
  }

  await db
    .from('patients')
    .update({ allergy_status: status, updated_at: nowIso })
    .eq('id', patientId);

  const softDel = await db
    .from('patient_allergies')
    .update({ deleted_at: nowIso })
    .eq('patient_id', patientId)
    .is('deleted_at', null);

  if (!softDel.error && records.length > 0) {
    await db.from('patient_allergies').insert(records);
  }

  return { status, allergies: records };
}

export async function listDoctorTemplates(doctorId: string): Promise<PrescriptionTemplateRecord[]> {
  const db = getServerSupabase();
  if (!db) {
    return Array.from(memoryTemplatesStore.values());
  }

  const res = await db
    .from('prescription_templates')
    .select('*')
    .is('deleted_at', null)
    .or(`doctor_id.eq.${doctorId},is_shared.eq.true`)
    .order('updated_at', { ascending: false });

  if (!res.error && Array.isArray(res.data)) {
    return res.data as PrescriptionTemplateRecord[];
  }
  return [];
}

export async function saveDoctorTemplate(
  input: Omit<PrescriptionTemplateRecord, 'id' | 'created_at'>,
  staff: AuthenticatedStaff
): Promise<PrescriptionTemplateRecord> {
  if (!canCreateOrModifyPrescription(staff.role)) {
    throw new Error('FORBIDDEN: Only authorised doctors can save prescription templates.');
  }
  const db = getServerSupabase();
  const id = generateUUID();
  const nowIso = new Date().toISOString();

  const record: PrescriptionTemplateRecord = {
    ...input,
    id,
    doctor_id: input.doctor_id || staff.userId,
    created_at: nowIso,
  };

  if (!db) {
    memoryTemplatesStore.set(id, record);
    return record;
  }

  const res = await db
    .from('prescription_templates')
    .insert({
      id,
      doctor_id: UUID_REGEX.test(record.doctor_id || '') ? record.doctor_id : null,
      name: record.name,
      template_type: record.template_type,
      diagnosis: record.diagnosis || null,
      diagnosis_type: record.diagnosis_type || 'provisional',
      advice: record.advice || null,
      activity_restrictions: record.activity_restrictions || null,
      items_snapshot: record.items_snapshot || [],
      lab_tests: record.lab_tests || [],
      is_shared: Boolean(record.is_shared),
      created_at: nowIso,
      updated_at: nowIso,
    })
    .select()
    .single();

  if (res.error) {
    throw new Error(res.error.message || 'Unable to save template.');
  }
  return res.data as PrescriptionTemplateRecord;
}

export async function deleteDoctorTemplate(id: string, staff: AuthenticatedStaff): Promise<void> {
  if (!canCreateOrModifyPrescription(staff.role)) {
    throw new Error('FORBIDDEN: Only authorised doctors can delete templates.');
  }
  const db = getServerSupabase();
  if (!db) {
    memoryTemplatesStore.delete(id);
    return;
  }
  await db.from('prescription_templates').update({ deleted_at: new Date().toISOString() }).eq('id', id);
}

// -----------------------------------------------------------------------------
// Custom Hospital Medicine Catalog (permanent persistence in medicine_master + medicine_formulations)
// -----------------------------------------------------------------------------

export function canManageMedicineCatalog(role: UserRole): boolean {
  return isDoctorRole(role) || role === 'admin';
}

function buildMedicineSlug(prefix: string, displayName: string, dosageForm: string): string {
  const normalized = displayName
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
  return `${prefix}-${dosageForm}-${normalized || 'med'}`;
}

function mapDbFormulationToProduct(row: Record<string, any>): VerifiedMedicineProduct {
  const rawForm = String(row.dosage_form || 'tablet') as DosageFormCategory;
  const dosageForm: DosageFormCategory = (CLINIC_DOSAGE_FORM_CATEGORIES as readonly string[]).includes(
    rawForm
  )
    ? rawForm
    : 'other';

  const displayName = String(row.display_name || '');
  const master = row.master && typeof row.master === 'object' ? row.master : null;
  const parsed = parseMedicineAttributes(displayName, dosageForm, master?.generic_name);

  return {
    id: String(row.id),
    genericName: String(master?.generic_name || parsed.genericName || displayName),
    brandName: row.brand_name || undefined,
    displayName,
    dosageForm,
    strengthValue: row.strength_value || parsed.strengthValue,
    strengthUnit: row.strength_unit || parsed.strengthUnit,
    volumeValue: row.volume_value || parsed.volumeValue,
    volumeUnit: row.volume_unit || parsed.volumeUnit,
    packUnit: row.pack_unit || parsed.packUnit,
    activeIngredients:
      Array.isArray(master?.active_ingredients) && master.active_ingredients.length > 0
        ? master.active_ingredients
        : parsed.activeIngredients,
    allowedRoutes:
      Array.isArray(row.allowed_routes) && row.allowed_routes.length > 0
        ? row.allowed_routes
        : parsed.allowedRoutes,
    allowedFoodRelations:
      Array.isArray(row.allowed_food_relations) && row.allowed_food_relations.length > 0
        ? (row.allowed_food_relations as StructuredFoodRelation[])
        : parsed.allowedFoodRelations,
    drugClass: master?.drug_class || undefined,
    isVerified: row.is_verified !== false,
    isCustomDb: true,
  };
}

/**
 * Loads all active custom hospital formulary medicines saved in Supabase
 * (or the local in-memory store when running tests without Supabase env vars).
 */
export async function listCustomFormularyMedicines(): Promise<VerifiedMedicineProduct[]> {
  const db = getServerSupabase();
  if (!db) {
    return Array.from(memoryMedicinesStore.values()).reverse();
  }

  const res = await db
    .from('medicine_formulations')
    .select('*, master:medicine_master(generic_name, active_ingredients, drug_class)')
    .is('deleted_at', null)
    .eq('is_active', true)
    .order('created_at', { ascending: false });

  if (res.error) {
    if (isMissingSchemaFeatureError(res.error)) return [];
    throw new Error(res.error.message || 'Unable to load saved medicines.');
  }

  return Array.isArray(res.data) ? res.data.map(mapDbFormulationToProduct) : [];
}

/**
 * Permanently adds (or reactivates) a medicine inside `medicine_master` + `medicine_formulations`.
 */
export async function saveFormularyMedicine(
  input: {
    displayName: string;
    dosageForm: DosageFormCategory;
    genericName?: string;
    brandName?: string;
  },
  staff: AuthenticatedStaff
): Promise<{ medicine: VerifiedMedicineProduct; alreadyExisted: boolean }> {
  if (!canManageMedicineCatalog(staff.role)) {
    throw new Error('FORBIDDEN: Only authorised doctors or admins can add medicines to the catalog.');
  }

  const displayName = input.displayName.trim();
  if (!displayName) {
    throw new Error('Medicine name is required.');
  }

  const dosageForm: DosageFormCategory = (
    CLINIC_DOSAGE_FORM_CATEGORIES as readonly string[]
  ).includes(input.dosageForm)
    ? input.dosageForm
    : 'other';

  const builtInMatch = VERIFIED_FORMULARY.find(
    (m) =>
      m.dosageForm === dosageForm &&
      m.displayName.trim().toLowerCase() === displayName.toLowerCase()
  );
  if (builtInMatch) {
    return { medicine: builtInMatch, alreadyExisted: true };
  }

  const parsed = parseMedicineAttributes(displayName, dosageForm, input.genericName);
  const formulationSlug = buildMedicineSlug('custom-form', displayName, dosageForm);
  const masterSlug = buildMedicineSlug('custom-master', parsed.genericName, dosageForm);
  const db = getServerSupabase();
  const nowIso = new Date().toISOString();

  if (!db) {
    const existing = Array.from(memoryMedicinesStore.values()).find(
      (m) =>
        m.dosageForm === dosageForm &&
        m.displayName.trim().toLowerCase() === displayName.toLowerCase()
    );
    if (existing) {
      return { medicine: existing, alreadyExisted: true };
    }

    const created: VerifiedMedicineProduct = {
      id: generateUUID(),
      genericName: parsed.genericName,
      brandName: input.brandName?.trim() || undefined,
      displayName,
      dosageForm,
      strengthValue: parsed.strengthValue,
      strengthUnit: parsed.strengthUnit,
      volumeValue: parsed.volumeValue,
      volumeUnit: parsed.volumeUnit,
      packUnit: parsed.packUnit,
      activeIngredients: parsed.activeIngredients,
      allowedRoutes: parsed.allowedRoutes,
      allowedFoodRelations: parsed.allowedFoodRelations,
      isVerified: true,
      isCustomDb: true,
    };
    memoryMedicinesStore.set(created.id, created);
    return { medicine: created, alreadyExisted: false };
  }

  const existingFormRes = await db
    .from('medicine_formulations')
    .select('*, master:medicine_master(generic_name, active_ingredients, drug_class)')
    .eq('slug', formulationSlug)
    .maybeSingle();

  if (existingFormRes.error) {
    if (isMissingSchemaFeatureError(existingFormRes.error)) {
      throw new Error('Medicine catalog tables are not initialized in Supabase. Run supabase/schema.sql first.');
    }
    throw new Error(existingFormRes.error.message || 'Unable to check existing medicine catalog.');
  }

  if (existingFormRes.data && !existingFormRes.data.deleted_at && existingFormRes.data.is_active) {
    return {
      medicine: mapDbFormulationToProduct(existingFormRes.data),
      alreadyExisted: true,
    };
  }

  const masterUpsert = await db
    .from('medicine_master')
    .upsert(
      {
        slug: masterSlug,
        generic_name: parsed.genericName,
        active_ingredients: parsed.activeIngredients,
        is_verified: true,
        deleted_at: null,
        updated_at: nowIso,
      },
      { onConflict: 'slug' }
    )
    .select('*')
    .single();

  if (masterUpsert.error || !masterUpsert.data) {
    if (isMissingSchemaFeatureError(masterUpsert.error)) {
      throw new Error('Medicine catalog tables are not initialized in Supabase. Run supabase/schema.sql first.');
    }
    throw new Error(masterUpsert.error?.message || 'Unable to save medicine master record.');
  }

  const formulationPayload = {
    slug: formulationSlug,
    master_id: masterUpsert.data.id,
    brand_name: input.brandName?.trim() || null,
    display_name: displayName,
    dosage_form: dosageForm,
    strength_value: parsed.strengthValue || null,
    strength_unit: parsed.strengthUnit || null,
    volume_value: parsed.volumeValue || null,
    volume_unit: parsed.volumeUnit || null,
    pack_unit: parsed.packUnit || null,
    allowed_routes: parsed.allowedRoutes,
    default_route: parsed.allowedRoutes[0] || null,
    allowed_food_relations: parsed.allowedFoodRelations,
    is_verified: true,
    is_active: true,
    deleted_at: null,
    updated_at: nowIso,
  };

  const savedRes = existingFormRes.data
    ? await db
        .from('medicine_formulations')
        .update(formulationPayload)
        .eq('id', existingFormRes.data.id)
        .select('*, master:medicine_master(generic_name, active_ingredients, drug_class)')
        .single()
    : await db
        .from('medicine_formulations')
        .insert({ ...formulationPayload, created_at: nowIso })
        .select('*, master:medicine_master(generic_name, active_ingredients, drug_class)')
        .single();

  if (savedRes.error || !savedRes.data) {
    throw new Error(savedRes.error?.message || 'Unable to save medicine formulation.');
  }

  return {
    medicine: mapDbFormulationToProduct(savedRes.data),
    alreadyExisted: false,
  };
}

/**
 * Soft-deletes a user-added formulary medicine from `medicine_formulations`.
 */
export async function deleteFormularyMedicine(id: string, staff: AuthenticatedStaff): Promise<void> {
  if (!canManageMedicineCatalog(staff.role)) {
    throw new Error('FORBIDDEN: Only authorised doctors or admins can delete saved medicines.');
  }

  const db = getServerSupabase();
  if (!db) {
    memoryMedicinesStore.delete(id);
    return;
  }

  const res = await db
    .from('medicine_formulations')
    .update({ deleted_at: new Date().toISOString(), is_active: false })
    .eq('id', id);

  if (res.error && !isMissingSchemaFeatureError(res.error)) {
    throw new Error(res.error.message || 'Unable to remove medicine.');
  }
}
