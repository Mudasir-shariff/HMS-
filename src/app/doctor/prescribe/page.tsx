'use client';

import { useCallback, useEffect, useMemo, useRef, useState, Suspense } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Bookmark,
  Calendar,
  CheckCircle,
  Download,
  Eye,
  FileEdit,
  History,
  Lock,
  MessageSquare,
  Plus,
  Printer,
  RotateCcw,
  Save,
  Search,
  ShieldAlert,
  Stethoscope,
  X,
  Ban,
} from 'lucide-react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useQueryClient } from '@tanstack/react-query';
import { clsx } from 'clsx';
import { Button, Card, Dialog, Input, Textarea, useToast } from '@/components/ui';
import { useShellUi } from '@/components/layout';
import { useAuth } from '@/lib/auth/context';
import { SINGLE_LOGIN_IDS } from '@/lib/auth/roles';
import {
  useDoctors,
  useHospitalSettings,
  usePatients,
  usePrescriptions,
  useVisits,
} from '@/lib/query/hooks';
import { queryKeys } from '@/lib/query/keys';
import { createClient } from '@/lib/supabase/client';
import { registerPatientAndVisitAtomic } from '@/lib/api/mutations';
import { broadcastChange } from '@/lib/realtime/realtime-provider';
import { formatClinicAutoDate } from '@/lib/utils/date';
import { generateUUID } from '@/lib/utils/quantity';
import {
  isValidIndianPhone,
  normalizePatientGender,
  validateQuickPatientInput,
} from '@/lib/utils/validation';
import { QuickPatientFields } from '@/components/doctor/QuickPatientFields';
import {
  createCustomMedicationItem,
  createMedicationFromProduct,
} from '@/lib/prescriptions/category-config';
import { convertDbItemToStructured, formatStructuredMedicationRow } from '@/lib/prescriptions/formatting';
import { validatePrescriptionClinical } from '@/lib/prescriptions/validation';
import {
  deleteSavedMedicineApi,
  deleteTemplateApi,
  fetchPatientAllergiesApi,
  fetchSavedMedicinesApi,
  fetchTemplatesApi,
  lifecyclePrescriptionApi,
  saveMedicineToDatabaseApi,
  savePatientAllergiesApi,
  savePrescriptionApi,
  saveTemplateApi,
} from '@/lib/prescriptions/client';
import type {
  AllergyStatus,
  ClinicalWarningOverride,
  DiagnosisType,
  DosageFormCategory,
  PatientAllergyRecord,
  PrescriptionLifecycleStatus,
  PrescriptionTemplateRecord,
  StructuredMedicationItem,
  StructuredPrescriptionPayload,
  VerifiedMedicineProduct,
  VitalsData,
} from '@/lib/prescriptions/types';
import type { Patient, PatientGender, Prescription, Visit } from '@/lib/types/database';
import { MedicineSearchPanel } from '@/components/prescriptions/MedicineSearchPanel';
import { DynamicMedicationCard } from '@/components/prescriptions/DynamicMedicationCard';
import { PrescriptionDocument } from '@/components/prescriptions/PrescriptionDocument';
import {
  DoctorTemplatesModal,
  PreviousRxModal,
} from '@/components/prescriptions/PreviousRxAndTemplatesModal';

const LAB_TEST_SUGGESTIONS = [
  'Complete Blood Count (CBC)',
  'Fasting Blood Sugar (FBS)',
  'Postprandial Blood Sugar (PPBS)',
  'HbA1c (Glycated Hemoglobin)',
  'Lipid Profile',
  'Kidney Function Test (KFT / RFT)',
  'Liver Function Test (LFT)',
  'Thyroid Stimulating Hormone (TSH)',
  'Urine Routine & Microscopy',
  '12-Lead ECG',
  'Chest X-Ray PA View',
  'Ultrasound Whole Abdomen',
  'Serum Creatinine & Electrolytes',
];

export default function PrescribePage() {
  return (
    <Suspense
      fallback={
        <div className="flex items-center justify-center h-64">
          <div className="h-8 w-8 rounded-full border-2 border-[var(--green-600)] border-t-transparent animate-spin" />
        </div>
      }
    >
      <PrescribeContentKeyed />
    </Suspense>
  );
}

function PrescribeContentKeyed() {
  const searchParams = useSearchParams();
  const visitId = searchParams.get('visitId') || '';
  const patientId = searchParams.get('patientId') || '';
  return <PrescribeContent key={`${visitId}-${patientId}`} />;
}

function PrescribeContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const queryClient = useQueryClient();
  const toast = useToast();
  const { user, loading: authLoading } = useAuth();
  const { setHideMobileBottomNav } = useShellUi();

  const { data: doctors = [] } = useDoctors();
  const { data: settings = { hospital_name: 'RADHAKRISHNA HOSPITAL' } as any } = useHospitalSettings();
  const { data: patients = [] } = usePatients();
  const { data: visits = [] } = useVisits();
  const { data: prescriptions = [] } = usePrescriptions();

  const visitId = searchParams.get('visitId') || '';
  const patientIdParam = searchParams.get('patientId') || '';
  const hasExplicitUrlPatient = Boolean(searchParams.get('name') || searchParams.get('uhid'));
  const patientNameParam = searchParams.get('name') || 'Select Patient';
  const uhidParam = searchParams.get('uhid') || '—';
  const ageParam = Number(searchParams.get('age') || '0');
  const genderParam = normalizePatientGender(searchParams.get('gender'));
  const doctorId = searchParams.get('doctorId') || user?.doctorId || user?.id || SINGLE_LOGIN_IDS.DOCTOR;
  const uaid = searchParams.get('uaid') || '';
  const stayDayNumber = searchParams.get('day') ? Number(searchParams.get('day')) : undefined;

  const [manualPatientId, setManualPatientId] = useState('');
  const [patientEntryMode, setPatientEntryMode] = useState<'new' | 'existing'>('new');
  const [quickName, setQuickName] = useState('');
  const [quickAge, setQuickAge] = useState('');
  const [quickGender, setQuickGender] = useState<PatientGender | ''>('');
  const [quickErrors, setQuickErrors] = useState<Record<string, string>>({});
  const [registeredContext, setRegisteredContext] = useState<{ patient: Patient; visit: Visit } | null>(null);
  const [autoDateLabel, setAutoDateLabel] = useState('');

  const activeVisit = visits.find((v) => v.id === (registeredContext?.visit.id || visitId));
  const effectivePatientIdParam =
    registeredContext?.patient.id || patientIdParam || manualPatientId || activeVisit?.patient_id || '';
  const activePatient =
    registeredContext?.patient ||
    patients.find(
      (p) => (effectivePatientIdParam && p.id === effectivePatientIdParam) || (uhidParam !== '—' && p.uhid === uhidParam)
    );
  const isStandaloneConsultation =
    !visitId && !patientIdParam && !uaid && !hasExplicitUrlPatient && !registeredContext;
  const usingInlineNewPatient = isStandaloneConsultation && patientEntryMode === 'new';

  const resolvedPatientId = activePatient?.id || effectivePatientIdParam || '';
  const resolvedPatientName =
    activePatient?.name ||
    (usingInlineNewPatient ? quickName.trim() || 'New Patient' : patientNameParam);
  const resolvedUhid =
    activePatient?.uhid ||
    (usingInlineNewPatient ? 'Auto UHID' : uhidParam);
  const resolvedAge =
    activePatient?.age ??
    (usingInlineNewPatient ? (Number(quickAge) || 0) : ageParam);
  const resolvedGender: PatientGender | undefined =
    normalizePatientGender(activePatient?.gender) ??
    (usingInlineNewPatient ? normalizePatientGender(quickGender) : genderParam);

  const matchedDoctor = doctors.find((d) => d.id === doctorId) || doctors[0];
  const rawDocName = matchedDoctor?.full_name || user?.fullName;
  const doctor = useMemo(
    () => ({
      id: matchedDoctor?.id || doctorId || SINGLE_LOGIN_IDS.DOCTOR,
      fullName:
        !rawDocName || rawDocName === 'Doctor RK' || rawDocName === 'Dr. Pruthveesh .R'
          ? 'Dr. Pruthvesh R.'
          : rawDocName,
      specialization:
        matchedDoctor?.specialization || user?.specialization || 'Trauma & Joint Replacement Surgeon',
      qualification: matchedDoctor?.qualification || 'M.B.B.S, M.S. (Ortho)',
      regNumber: matchedDoctor?.reg_number || 'KMC No.: 76483',
      consultationRoom: matchedDoctor?.consultation_room || user?.consultationRoom || 'OPD Room 1',
      phone: matchedDoctor?.phone || user?.phone || settings?.phone || '',
    }),
    [matchedDoctor, doctorId, rawDocName, user, settings]
  );

  // Locate existing Rx strictly scoped to this encounter
  const existingRx = useMemo(() => {
    if (!prescriptions || prescriptions.length === 0) return null;
    if (visitId) return prescriptions.find((p) => p.visit_id === visitId) || null;
    if (uaid && stayDayNumber !== undefined) {
      return prescriptions.find((p) => p.uaid === uaid && p.stay_day_number === stayDayNumber) || null;
    }
    return null;
  }, [prescriptions, visitId, uaid, stayDayNumber]);

  const previousPatientPrescriptions = useMemo(() => {
    if (!resolvedPatientId) return [];
    return prescriptions.filter(
      (p) => p.patient_id === resolvedPatientId && p.id !== existingRx?.id && p.status !== 'cancelled'
    );
  }, [prescriptions, resolvedPatientId, existingRx?.id]);

  // Core Structured Consultation State (Zero hardcoded placeholder diagnosis or advice)
  const [rxId, setRxId] = useState<string>(() => existingRx?.id || generateUUID());
  const [rxNumber, setRxNumber] = useState<string | undefined>(() => existingRx?.rx_number);
  const [rxStatus, setRxStatus] = useState<PrescriptionLifecycleStatus>(
    () => (existingRx?.status as PrescriptionLifecycleStatus) || 'draft'
  );
  const [isAmending, setIsAmending] = useState(false);
  const [amendmentReason, setAmendmentReason] = useState(existingRx?.amendment_reason || '');
  const [cancelledReason, setCancelledReason] = useState(existingRx?.cancelled_reason || '');

  const [chiefComplaints, setChiefComplaints] = useState(existingRx?.chief_complaints || '');
  const [medicalHistory, setMedicalHistory] = useState(existingRx?.medical_history || '');
  const [currentMedications, setCurrentMedications] = useState(existingRx?.current_medications || '');
  const [vitals, setVitals] = useState<VitalsData>(() => (existingRx?.vitals as VitalsData) || {});
  const [clinicalExamination, setClinicalExamination] = useState(existingRx?.clinical_examination || '');
  const [diagnosis, setDiagnosis] = useState(existingRx?.diagnosis || '');
  const [diagnosisType, setDiagnosisType] = useState<DiagnosisType>(existingRx?.diagnosis_type || 'provisional');

  // Allergies
  const [allergyStatus, setAllergyStatus] = useState<AllergyStatus>(
    () => (existingRx?.allergy_status as AllergyStatus) || activePatient?.allergy_status || 'not_recorded'
  );
  const [allergies, setAllergies] = useState<PatientAllergyRecord[]>(
    () => (existingRx?.allergy_snapshot as unknown as PatientAllergyRecord[]) || []
  );
  const [newAllergen, setNewAllergen] = useState('');
  const [newAllergyReaction, setNewAllergyReaction] = useState('');
  const [newAllergySeverity, setNewAllergySeverity] = useState<'mild' | 'moderate' | 'severe'>('moderate');

  // Medications, Labs, Advice, Restrictions & Follow-Up
  const [items, setItems] = useState<StructuredMedicationItem[]>(() =>
    existingRx?.items ? existingRx.items.map(convertDbItemToStructured) : []
  );
  const [labTests, setLabTests] = useState<string[]>(() =>
    existingRx?.lab_tests ? existingRx.lab_tests.map((l) => l.test_name).filter(Boolean) : []
  );
  const [labSearch, setLabSearch] = useState('');

  const [advice, setAdvice] = useState(() => {
    const raw = existingRx?.notes || activeVisit?.instructions || '';
    return raw
      .split(/\r?\n/)
      .filter(
        (l) =>
          !l.startsWith('AVOID: 1. LIFTING') &&
          !l.startsWith('RESTRICTIONS: NO MASSAGE') &&
          !l.startsWith('IF ALLERGY: STOP MEDICINES')
      )
      .join('\n');
  });
  const [activityRestrictions, setActivityRestrictions] = useState(existingRx?.activity_restrictions || '');
  const [additionalNote, setAdditionalNote] = useState(existingRx?.additional_note || '');
  const [stampAvoid, setStampAvoid] = useState(() => Boolean(existingRx?.notes?.includes('AVOID: 1. LIFTING')));
  const [stampNoMassage, setStampNoMassage] = useState(() => Boolean(existingRx?.notes?.includes('NO MASSAGE')));
  const [stampAllergyAlert, setStampAllergyAlert] = useState(() => Boolean(existingRx?.notes?.includes('IF ALLERGY:')));
  const [followUpDate, setFollowUpDate] = useState(
    () => existingRx?.follow_up_date || activeVisit?.follow_up_date || ''
  );
  const [followUpInstructions, setFollowUpInstructions] = useState(existingRx?.follow_up_instructions || '');
  const [warningOverrideReason, setWarningOverrideReason] = useState('');

  // UI & Navigation State
  const [mode, setMode] = useState<'edit' | 'preview'>(() =>
    existingRx?.status === 'finalised' ||
      existingRx?.status === 'amended' ||
      existingRx?.status === 'cancelled'
      ? 'preview'
      : 'edit'
  );
  const [paperSize, setPaperSize] = useState<'A4' | 'A5' | 'thermal'>(
    settings?.prescription_paper_size === 'thermal_80mm'
      ? 'thermal'
      : settings?.prescription_paper_size === 'A5'
        ? 'A5'
        : 'A4'
  );
  const [isDirty, setIsDirty] = useState(false);
  const [localDraftSavedAt, setLocalDraftSavedAt] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const saveLockRef = useRef(false);

  const [showPreviousRxModal, setShowPreviousRxModal] = useState(false);
  const [showTemplatesModal, setShowTemplatesModal] = useState(false);
  const [templates, setTemplates] = useState<PrescriptionTemplateRecord[]>([]);
  const [savedMedicines, setSavedMedicines] = useState<VerifiedMedicineProduct[]>([]);
  const [showAmendDialog, setShowAmendDialog] = useState(false);
  const [pendingAmendReason, setPendingAmendReason] = useState('');
  const [showCancelDialog, setShowCancelDialog] = useState(false);
  const [pendingCancelReason, setPendingCancelReason] = useState('');
  const [showDiscardConfirm, setShowDiscardConfirm] = useState(false);
  const [showMoreNotes, setShowMoreNotes] = useState(
    () => Boolean(existingRx?.activity_restrictions?.trim() || existingRx?.additional_note?.trim())
  );
  const [showValidationErrors, setShowValidationErrors] = useState(false);

  const draftStorageKey = `hms_rx_draft:${visitId || resolvedPatientId || 'adhoc'}:${user?.id || 'doc'}`;
  const isLocked =
    (rxStatus === 'finalised' || rxStatus === 'amended' || rxStatus === 'cancelled') && !isAmending;

  // Enforce Doctor-only UI access
  useEffect(() => {
    if (!authLoading && user && user.role !== 'doctor') {
      toast.error('Only authorised doctors can access clinical prescribing.');
      router.replace('/');
    }
  }, [authLoading, user, router, toast]);

  useEffect(() => {
    setHideMobileBottomNav(mode === 'edit');
    return () => setHideMobileBottomNav(false);
  }, [mode, setHideMobileBottomNav]);

  // Mark visit 'in_consultation' when doctor opens waiting visit
  useEffect(() => {
    if (!visitId || !activeVisit || activeVisit.status !== 'waiting' || user?.role !== 'doctor') return;
    queryClient.setQueriesData<Visit[]>({ queryKey: queryKeys.visits.all }, (old) =>
      old ? old.map((v) => (v.id === visitId ? { ...v, status: 'in_consultation' } : v)) : []
    );
    broadcastChange('visit_updated', { visit: { id: visitId, status: 'in_consultation' } });
    void createClient()
      .from('visits')
      .update({ status: 'in_consultation', updated_at: new Date().toISOString() })
      .eq('id', visitId);
  }, [visitId, activeVisit, user?.role, queryClient]);

  // Hydrate patient allergies & doctor templates
  useEffect(() => {
    if (resolvedPatientId && /^[0-9a-f-]{36}$/i.test(resolvedPatientId) && !existingRx) {
      void fetchPatientAllergiesApi(resolvedPatientId).then((res) => {
        setAllergyStatus(res.status);
        setAllergies(res.allergies);
      });
    }
  }, [resolvedPatientId, existingRx]);

  useEffect(() => {
    if (user?.role === 'doctor') {
      void fetchTemplatesApi().then(setTemplates);
      void fetchSavedMedicinesApi().then(setSavedMedicines);
    }
  }, [user?.role]);

  // Hydrate existingRx if fetched async after initial render
  const hydratedIdRef = useRef<string | null>(existingRx?.id || null);
  useEffect(() => {
    if (existingRx && existingRx.id !== hydratedIdRef.current) {
      hydratedIdRef.current = existingRx.id;
      setRxId(existingRx.id);
      setRxNumber(existingRx.rx_number);
      setRxStatus((existingRx.status as PrescriptionLifecycleStatus) || 'finalised');
      setAmendmentReason(existingRx.amendment_reason || '');
      setCancelledReason(existingRx.cancelled_reason || '');
      setChiefComplaints(existingRx.chief_complaints || '');
      setMedicalHistory(existingRx.medical_history || '');
      setCurrentMedications(existingRx.current_medications || '');
      setVitals((existingRx.vitals as VitalsData) || {});
      setClinicalExamination(existingRx.clinical_examination || '');
      setDiagnosis(existingRx.diagnosis || '');
      setDiagnosisType(existingRx.diagnosis_type || 'provisional');
      if (existingRx.allergy_status) setAllergyStatus(existingRx.allergy_status as AllergyStatus);
      if (existingRx.allergy_snapshot) setAllergies(existingRx.allergy_snapshot as any);
      if (existingRx.items) setItems(existingRx.items.map(convertDbItemToStructured));
      if (existingRx.lab_tests) setLabTests(existingRx.lab_tests.map((l) => l.test_name).filter(Boolean));
      const rawNotes = existingRx.notes || '';
      setAdvice(
        rawNotes
          .split(/\r?\n/)
          .filter(
            (l) =>
              !l.startsWith('AVOID: 1. LIFTING') &&
              !l.startsWith('RESTRICTIONS: NO MASSAGE') &&
              !l.startsWith('IF ALLERGY: STOP MEDICINES')
          )
          .join('\n')
      );
      setStampAvoid(rawNotes.includes('AVOID: 1. LIFTING'));
      setStampNoMassage(rawNotes.includes('NO MASSAGE'));
      setStampAllergyAlert(rawNotes.includes('IF ALLERGY:'));
      setActivityRestrictions(existingRx.activity_restrictions || '');
      setAdditionalNote(existingRx.additional_note || '');
      setFollowUpDate(existingRx.follow_up_date || '');
      setFollowUpInstructions(existingRx.follow_up_instructions || '');
      if (
        existingRx.status === 'finalised' ||
        existingRx.status === 'amended' ||
        existingRx.status === 'cancelled'
      ) {
        setMode('preview');
      }
    }
  }, [existingRx]);

  useEffect(() => {
    setAutoDateLabel(formatClinicAutoDate(existingRx?.finalised_at || existingRx?.created_at));
  }, [existingRx?.finalised_at, existingRx?.created_at]);

  // Recover local offline draft if no server-finalised Rx exists
  useEffect(() => {
    if (existingRx || typeof window === 'undefined') return;
    try {
      const raw = localStorage.getItem(draftStorageKey);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      if (parsed?.items || parsed?.diagnosis || parsed?.advice) {
        if (Array.isArray(parsed.items)) setItems(parsed.items);
        if (parsed.diagnosis) setDiagnosis(parsed.diagnosis);
        if (parsed.diagnosisType) setDiagnosisType(parsed.diagnosisType);
        if (parsed.chiefComplaints) setChiefComplaints(parsed.chiefComplaints);
        if (parsed.medicalHistory) setMedicalHistory(parsed.medicalHistory);
        if (parsed.currentMedications) setCurrentMedications(parsed.currentMedications);
        if (parsed.vitals) setVitals(parsed.vitals);
        if (parsed.clinicalExamination) setClinicalExamination(parsed.clinicalExamination);
        if (parsed.advice) setAdvice(parsed.advice);
        if (parsed.activityRestrictions) setActivityRestrictions(parsed.activityRestrictions);
        if (parsed.additionalNote) setAdditionalNote(parsed.additionalNote);
        if (Array.isArray(parsed.labTests)) setLabTests(parsed.labTests);
        if (parsed.followUpDate) setFollowUpDate(parsed.followUpDate);
        if (parsed.followUpInstructions) setFollowUpInstructions(parsed.followUpInstructions);
        setLocalDraftSavedAt(parsed.savedAt || new Date().toISOString());
      }
    } catch {
      // Ignore corrupt local draft
    }
  }, [draftStorageKey, existingRx]);

  const buildPayload = useCallback(
    (
      status: PrescriptionLifecycleStatus,
      idempotencyKey?: string,
      regOverride?: { patient: Patient; visit: Visit }
    ): StructuredPrescriptionPayload => {
      const warningsForAck: ClinicalWarningOverride[] = [];
      if (warningOverrideReason.trim()) {
        warningsForAck.push({
          code: 'ALLERGY_MATCH',
          message: 'Doctor reviewed clinical warnings and documented override.',
          overrideReason: warningOverrideReason.trim(),
          acknowledgedAt: new Date().toISOString(),
        });
      }

      const targetPatient = regOverride?.patient || activePatient;
      const targetVisitId = regOverride?.visit.id || visitId || activeVisit?.id || undefined;
      const targetPatientId = targetPatient?.id || resolvedPatientId || generateUUID();
      const targetUhid = targetPatient?.uhid || resolvedUhid;
      const targetName = targetPatient?.name || resolvedPatientName;
      const targetAge = targetPatient?.age ?? resolvedAge;
      const targetGender = normalizePatientGender(targetPatient?.gender) ?? resolvedGender;

      return {
        id: rxId,
        rxNumber,
        visitId: targetVisitId,
        patientId: targetPatientId,
        doctorId: doctor.id,
        uaid: uaid || undefined,
        stayDayNumber,
        status,
        chiefComplaints,
        medicalHistory,
        currentMedications,
        vitals,
        clinicalExamination,
        diagnosis,
        diagnosisType,
        allergyStatus,
        allergies,
        items: items.map((it, idx) => ({ ...it, sortOrder: idx })),
        labTests,
        advice,
        activityRestrictions,
        additionalNote,
        followUpDate: followUpDate || undefined,
        followUpInstructions,
        stampAvoid,
        stampNoMassage,
        stampAllergyAlert,
        clinicalWarningsAcknowledged: warningsForAck,
        amendmentReason: isAmending ? amendmentReason : undefined,
        cancelledReason,
        idempotencyKey,
        doctorSnapshot: {
          ...doctor,
          qualification: doctor.qualification || undefined,
          specialization: doctor.specialization || undefined,
          regNumber: doctor.regNumber || undefined,
          consultationRoom: doctor.consultationRoom || undefined,
          phone: doctor.phone || undefined,
        },
        patientSnapshot: {
          id: targetPatientId,
          uhid: targetUhid,
          name: targetName,
          age: targetAge,
          gender: targetGender || undefined,
          phone: targetPatient?.phone || undefined,
          bloodGroup: targetPatient?.blood_group || undefined,
        },
      };
    },
    [
      rxId,
      rxNumber,
      visitId,
      activeVisit?.id,
      activePatient,
      resolvedPatientId,
      doctor,
      uaid,
      stayDayNumber,
      chiefComplaints,
      medicalHistory,
      currentMedications,
      vitals,
      clinicalExamination,
      diagnosis,
      diagnosisType,
      allergyStatus,
      allergies,
      items,
      labTests,
      advice,
      activityRestrictions,
      additionalNote,
      followUpDate,
      followUpInstructions,
      stampAvoid,
      stampNoMassage,
      stampAllergyAlert,
      warningOverrideReason,
      isAmending,
      amendmentReason,
      cancelledReason,
      resolvedUhid,
      resolvedPatientName,
      resolvedAge,
      resolvedGender,
    ]
  );

  // Autosave Local Draft whenever editing
  useEffect(() => {
    if (!isDirty || isLocked || typeof window === 'undefined') return;
    const timer = setTimeout(() => {
      const savedAt = new Date().toISOString();
      try {
        localStorage.setItem(
          draftStorageKey,
          JSON.stringify({
            items,
            diagnosis,
            diagnosisType,
            chiefComplaints,
            medicalHistory,
            currentMedications,
            vitals,
            clinicalExamination,
            advice,
            activityRestrictions,
            additionalNote,
            labTests,
            followUpDate,
            followUpInstructions,
            savedAt,
          })
        );
        setLocalDraftSavedAt(savedAt);
      } catch {
        // Ignore storage quota errors
      }
    }, 600);
    return () => clearTimeout(timer);
  }, [
    isDirty,
    isLocked,
    draftStorageKey,
    items,
    diagnosis,
    diagnosisType,
    chiefComplaints,
    medicalHistory,
    currentMedications,
    vitals,
    clinicalExamination,
    advice,
    activityRestrictions,
    additionalNote,
    labTests,
    followUpDate,
    followUpInstructions,
  ]);

  // Warn on tab close/reload if unsaved changes exist
  useEffect(() => {
    const handler = (e: BeforeUnloadEvent) => {
      if (isDirty && !isLocked) {
        e.preventDefault();
        e.returnValue = '';
      }
    };
    window.addEventListener('beforeunload', handler);
    return () => window.removeEventListener('beforeunload', handler);
  }, [isDirty, isLocked]);

  const currentPayload = useMemo(
    () => buildPayload(isAmending ? 'amended' : rxStatus),
    [buildPayload, isAmending, rxStatus]
  );

  const validation = useMemo(
    () =>
      validatePrescriptionClinical(currentPayload, {
        targetStatus: isAmending ? 'amended' : 'finalised',
      }),
    [currentPayload, isAmending]
  );

  const criticalWarnings = validation.warnings.filter((w) => w.code !== 'ALLERGY_STATUS_NOT_RECORDED');
  const hasAllergyAlert = validation.warnings.some((w) => w.code === 'ALLERGY_MATCH');
  const allergyOverrideMissing = hasAllergyAlert && !warningOverrideReason.trim();

  function markDirty() {
    setIsDirty(true);
    setSaveError(null);
  }

  function handleSelectProduct(product: VerifiedMedicineProduct) {
    const newItem = createMedicationFromProduct(product, items.length);
    setItems((prev) => [...prev, newItem]);
    markDirty();
  }

  function handleAddCustom(name: string, dosageForm: DosageFormCategory) {
    const newItem = createCustomMedicationItem(name, dosageForm, items.length);
    setItems((prev) => [...prev, newItem]);
    markDirty();
  }

  async function handleSaveMedicineToDatabase(input: {
    displayName: string;
    dosageForm: DosageFormCategory;
    genericName?: string;
  }): Promise<VerifiedMedicineProduct> {
    const res = await saveMedicineToDatabaseApi(input);
    const saved = res.medicine;
    if (saved.isCustomDb) {
      setSavedMedicines((prev) => [saved, ...prev.filter((m) => m.id !== saved.id)]);
    }
    toast.success(
      res.alreadyExisted
        ? `${saved.displayName} is already in the database — added to prescription.`
        : `${saved.displayName} saved permanently to medicine database.`
    );
    return saved;
  }

  async function handleDeleteSavedMedicine(id: string): Promise<void> {
    await deleteSavedMedicineApi(id);
    setSavedMedicines((prev) => prev.filter((m) => m.id !== id));
    toast.success('Removed saved medicine from database.');
  }

  function moveItem(index: number, delta: -1 | 1) {
    setItems((prev) => {
      const target = index + delta;
      if (target < 0 || target >= prev.length) return prev;
      const copy = [...prev];
      const [removed] = copy.splice(index, 1);
      copy.splice(target, 0, removed);
      return copy.map((it, idx) => ({ ...it, sortOrder: idx }));
    });
    markDirty();
  }

  async function persistAllergiesIfNeeded(targetPatientId = resolvedPatientId) {
    if (targetPatientId && /^[0-9a-f-]{36}$/i.test(targetPatientId)) {
      await savePatientAllergiesApi(
        targetPatientId,
        allergyStatus,
        allergies.map((a) => ({
          allergenName: a.allergen_name,
          reaction: a.reaction,
          severity: a.severity,
        }))
      ).catch(() => { });
    }
  }

  async function persistPrescription(
    targetStatus: PrescriptionLifecycleStatus,
    options?: { openPreview?: boolean; triggerPrint?: boolean }
  ) {
    if (saveLockRef.current || isSaving) return;

    let validatedQuick: { name: string; age: number; gender: PatientGender } | null = null;
    if (isStandaloneConsultation) {
      if (patientEntryMode === 'existing') {
        if (!manualPatientId) {
          const msg = 'Please select an existing patient or switch to New Patient.';
          setSaveError(msg);
          toast.error(msg);
          return;
        }
      } else {
        const check = validateQuickPatientInput(quickName, quickAge, quickGender);
        if (!check.valid) {
          setQuickErrors(check.errors);
          setSaveError(check.firstMessage);
          toast.error(check.firstMessage);
          return;
        }
        setQuickErrors({});
        validatedQuick = { name: check.name, age: check.age, gender: check.gender };
      }
    }

    if (targetStatus === 'finalised' || targetStatus === 'amended') {
      if (!validation.validForFinalise) {
        setShowValidationErrors(true);
        const msg = validation.errors[0]?.message || 'Please complete highlighted medication fields first.';
        setSaveError(msg);
        toast.error(msg);
        return;
      }
      if (allergyOverrideMissing) {
        setShowValidationErrors(true);
        const msg = 'Document an explicit allergy override reason before finalising.';
        setSaveError(msg);
        toast.error(msg);
        return;
      }
    }

    saveLockRef.current = true;
    setIsSaving(true);
    setSaveError(null);
    const idempotencyKey = `rx:${rxId}:${targetStatus}:${Date.now()}`;

    try {
      let regOverride: { patient: Patient; visit: Visit } | undefined = registeredContext || undefined;
      if (validatedQuick && !regOverride) {
        regOverride = await registerPatientAndVisitAtomic({
          name: validatedQuick.name,
          age: validatedQuick.age,
          gender: validatedQuick.gender,
          phone: '',
          doctorId: doctor.id,
          forceNewPatient: true,
        });
        setRegisteredContext(regOverride);
      }

      await persistAllergiesIfNeeded(regOverride?.patient.id || resolvedPatientId);
      const payload = buildPayload(targetStatus, idempotencyKey, regOverride);

      const res =
        isAmending && rxId
          ? await lifecyclePrescriptionApi(rxId, 'amend', {
            reason: amendmentReason,
            payload,
          })
          : await savePrescriptionApi(payload);

      const savedRx = res.prescription;
      const finalNumber = res.rxNumber || rxNumber;
      const finalStatus = res.status || targetStatus;

      if (finalNumber) setRxNumber(finalNumber);
      setRxStatus(finalStatus);
      setIsAmending(false);
      setIsDirty(false);
      setShowValidationErrors(false);

      if (typeof window !== 'undefined' && (finalStatus === 'finalised' || finalStatus === 'amended')) {
        localStorage.removeItem(draftStorageKey);
        localStorage.removeItem(`hms_rx_draft:adhoc:${user?.id || 'doc'}`);
        setLocalDraftSavedAt(null);
      }

      if (savedRx) {
        queryClient.setQueriesData<Prescription[]>({ queryKey: queryKeys.prescriptions.all }, (old) =>
          old ? [savedRx, ...old.filter((p) => p.id !== savedRx.id)] : [savedRx]
        );
      }

      const activeVisitId = regOverride?.visit.id || visitId || activeVisit?.id;
      if ((finalStatus === 'finalised' || finalStatus === 'amended') && activeVisitId) {
        queryClient.setQueriesData<Visit[]>({ queryKey: queryKeys.visits.all }, (old) =>
          old ? old.map((v) => (v.id === activeVisitId ? { ...v, status: 'completed' } : v)) : []
        );
        broadcastChange('prescription_created', {
          prescription: savedRx,
          visit: regOverride?.visit
            ? { ...regOverride.visit, status: 'completed' }
            : activeVisit
              ? { ...activeVisit, status: 'completed' }
              : { id: activeVisitId, status: 'completed' },
        });
      }

      queryClient.invalidateQueries({ queryKey: queryKeys.prescriptions.all });
      queryClient.invalidateQueries({ queryKey: queryKeys.visits.all });

      toast.success(
        finalStatus === 'draft'
          ? 'Draft saved on server.'
          : finalStatus === 'amended'
            ? `Amended prescription ${finalNumber || ''} saved.`
            : `Prescription ${finalNumber || ''} finalised.`
      );

      if (options?.openPreview) setMode('preview');
      if (options?.triggerPrint) {
        setTimeout(() => window.print(), 300);
      }
    } catch (err: any) {
      const msg = err?.message || 'Unable to save prescription. Local draft remains intact.';
      setSaveError(msg);
      toast.error(msg);
    } finally {
      saveLockRef.current = false;
      setIsSaving(false);
    }
  }

  async function handleCancelRx() {
    if (!pendingCancelReason.trim()) return;
    setIsSaving(true);
    try {
      await lifecyclePrescriptionApi(rxId, 'cancel', { reason: pendingCancelReason.trim() });
      setRxStatus('cancelled');
      setCancelledReason(pendingCancelReason.trim());
      setShowCancelDialog(false);
      setPendingCancelReason('');
      queryClient.invalidateQueries({ queryKey: queryKeys.prescriptions.all });
      toast.success('Prescription cancelled and logged.');
    } catch (err: any) {
      toast.error(err?.message || 'Unable to cancel prescription.');
    } finally {
      setIsSaving(false);
    }
  }

  function handleBackToQueue() {
    if (isDirty && !isLocked) {
      setShowDiscardConfirm(true);
      return;
    }
    router.push('/doctor');
  }

  if (authLoading || (user && user.role !== 'doctor')) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="h-8 w-8 rounded-full border-2 border-[var(--green-600)] border-t-transparent animate-spin" />
      </div>
    );
  }

  // ──────────────────────────────────────────────────────────────────────────
  // PREVIEW & PRINT MODE
  // ──────────────────────────────────────────────────────────────────────────
  if (mode === 'preview') {
    const waText = encodeURIComponent(
      [
        `Prescription from ${settings.hospital_name || 'RADHAKRISHNA HOSPITAL'}`,
        rxNumber ? `Ref: ${rxNumber}` : '',
        `Patient: ${resolvedPatientName} (${resolvedAge}Y${resolvedGender ? ` / ${resolvedGender}` : ''})`,
        `Doctor: ${doctor.fullName}`,
        diagnosis.trim() ? `Diagnosis: ${diagnosis}` : '',
        items.length > 0
          ? `\nMedications:\n` +
          items
            .map((it, idx) => {
              const row = formatStructuredMedicationRow(it);
              const dosePrefix = it.prescribedDose?.trim() ? `${row.prescribedDose} · ` : '';
              return `${idx + 1}. ${row.medicineAndStrength} — ${dosePrefix}${row.frequencyAndTiming} · ${row.routeAndInstructions} · ${row.duration}`;
            })
            .join('\n')
          : '',
        advice.trim() ? `\nAdvice: ${advice}` : '',
        followUpDate
          ? `\nFollow-up: ${new Date(followUpDate).toLocaleDateString('en-IN', {
            day: '2-digit',
            month: 'short',
            year: 'numeric',
          })}`
          : '',
      ]
        .filter(Boolean)
        .join('\n')
    );

    return (
      <div className="py-4 max-w-4xl mx-auto">
        <div className="no-print bg-[var(--bg-card)] rounded-[var(--r-card)] p-4 sm:p-5 border border-[var(--line-soft)] shadow-[var(--shadow-float)] mb-6 space-y-3">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-base font-bold text-[var(--text-strong)]">
                  Prescription Preview {rxNumber ? `· ${rxNumber}` : ''}
                </h2>
                <span
                  className={clsx(
                    'text-[10px] font-bold uppercase px-2 py-0.5 rounded-full',
                    rxStatus === 'finalised' || rxStatus === 'amended'
                      ? 'bg-emerald-100 text-emerald-900'
                      : rxStatus === 'cancelled'
                        ? 'bg-red-100 text-red-900'
                        : 'bg-amber-100 text-amber-900'
                  )}
                >
                  {rxStatus}
                </span>
              </div>
              <p className="text-xs text-[var(--text-muted)] mt-0.5">
                {resolvedPatientName} · {resolvedUhid} · {doctor.fullName}
              </p>
            </div>

            <div className="space-y-2 w-full sm:w-auto">
              <div className="grid grid-cols-3 sm:flex items-center bg-white rounded-[var(--r-pill)] border border-[var(--line-soft)] p-0.5 text-xs">
                {(['A4', 'A5', 'thermal'] as const).map((sz) => (
                  <button
                    key={sz}
                    type="button"
                    onClick={() => setPaperSize(sz)}
                    className={clsx(
                      'px-2 sm:px-2.5 py-1.5 sm:py-1 rounded-[var(--r-pill)] font-semibold cursor-pointer text-center',
                      paperSize === sz ? 'bg-[var(--green-900)] text-white' : 'text-[var(--text-muted)]'
                    )}
                  >
                    {sz === 'thermal' ? '80mm' : `${sz} Sheet`}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-2 sm:flex sm:items-center sm:flex-wrap gap-1.5 sm:gap-2">
                <Button size="sm" icon={<Printer size={14} />} className="w-full sm:w-auto" onClick={() => window.print()}>
                  Print
                </Button>

                {rxNumber && (
                  <a
                    href={`/api/prescriptions/${encodeURIComponent(rxId)}/pdf?paper=${paperSize}&print=1`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center justify-center gap-1.5 min-h-[36px] h-9 px-3 rounded-[var(--r-control)] bg-white border border-[var(--line-soft)] text-xs font-semibold text-[var(--text-strong)] hover:bg-[var(--bg-tile)]"
                  >
                    <Download size={13} />
                    <span>PDF Sheet</span>
                  </a>
                )}

                {isValidIndianPhone(activePatient?.phone) && (
                  <a
                    href={`https://wa.me/91${activePatient!.phone}?text=${waText}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center justify-center gap-1.5 min-h-[36px] h-9 px-3 rounded-[var(--r-control)] bg-[#25D366] text-white text-xs font-semibold"
                  >
                    <MessageSquare size={13} />
                    <span>WhatsApp</span>
                  </a>
                )}

                {!isLocked ? (
                  <>
                    <Button
                      size="sm"
                      variant="secondary"
                      icon={<ArrowLeft size={13} />}
                      className="w-full sm:w-auto"
                      onClick={() => setMode('edit')}
                    >
                      Back to Edit
                    </Button>
                    <Button
                      size="sm"
                      variant="primary"
                      loading={isSaving}
                      disabled={!validation.validForFinalise || allergyOverrideMissing}
                      icon={<CheckCircle size={13} />}
                      className="w-full sm:w-auto col-span-2 sm:col-span-1"
                      onClick={() =>
                        persistPrescription(isAmending ? 'amended' : 'finalised', { openPreview: true })
                      }
                    >
                      {isAmending ? 'Save Amendment' : 'Finalise Rx'}
                    </Button>
                  </>
                ) : (
                  <>
                    {rxStatus !== 'cancelled' && (
                      <>
                        <Button
                          size="sm"
                          variant="secondary"
                          icon={<FileEdit size={13} />}
                          className="w-full sm:w-auto"
                          onClick={() => setShowAmendDialog(true)}
                        >
                          Amend Rx
                        </Button>
                        <Button
                          size="sm"
                          variant="danger"
                          icon={<Ban size={13} />}
                          className="w-full sm:w-auto"
                          onClick={() => setShowCancelDialog(true)}
                        >
                          Cancel Rx
                        </Button>
                      </>
                    )}
                    <Button
                      size="sm"
                      variant="secondary"
                      className="w-full sm:w-auto col-span-2 sm:col-span-1"
                      onClick={() => router.push('/doctor')}
                    >
                      Back to Queue
                    </Button>
                  </>
                )}
              </div>
            </div>
          </div>
        </div>

        <PrescriptionDocument
          data={currentPayload}
          paperSize={paperSize}
          hospitalName={settings?.hospital_name}
          hospitalHeader={settings?.prescription_header}
          hospitalAddress={settings?.address}
          hospitalPhone={settings?.phone}
          hospitalEmail={settings?.email}
          issuedAt={existingRx?.finalised_at || existingRx?.created_at}
        />

        {/* Amend Finalised Rx Dialog */}
        <Dialog
          open={showAmendDialog}
          onClose={() => setShowAmendDialog(false)}
          title="Amend Finalised Prescription"
          description="Finalised prescriptions cannot be silently overwritten. Provide a reason to open a traceable revision."
          maxWidth="md"
        >
          <div className="space-y-3 text-xs">
            <Textarea
              label="Reason for Amendment *"
              value={pendingAmendReason}
              onChange={(e) => setPendingAmendReason(e.target.value)}
              placeholder="e.g. Correct antibiotic route after patient review"
              rows={3}
            />
            <div className="flex justify-end gap-2">
              <Button size="sm" variant="secondary" onClick={() => setShowAmendDialog(false)}>
                Cancel
              </Button>
              <Button
                size="sm"
                variant="primary"
                disabled={!pendingAmendReason.trim()}
                onClick={() => {
                  setAmendmentReason(pendingAmendReason.trim());
                  setIsAmending(true);
                  setShowAmendDialog(false);
                  setMode('edit');
                }}
              >
                Unlock for Amendment
              </Button>
            </div>
          </div>
        </Dialog>

        {/* Cancel Finalised Rx Dialog */}
        <Dialog
          open={showCancelDialog}
          onClose={() => setShowCancelDialog(false)}
          title="Cancel Prescription"
          description="Cancelling records an immutable cancellation audit entry."
          maxWidth="md"
        >
          <div className="space-y-3 text-xs">
            <Textarea
              label="Reason for Cancellation *"
              value={pendingCancelReason}
              onChange={(e) => setPendingCancelReason(e.target.value)}
              placeholder="e.g. Entered under wrong visit / patient"
              rows={3}
            />
            <div className="flex justify-end gap-2">
              <Button size="sm" variant="secondary" onClick={() => setShowCancelDialog(false)}>
                Keep Active
              </Button>
              <Button
                size="sm"
                variant="danger"
                loading={isSaving}
                disabled={!pendingCancelReason.trim()}
                onClick={handleCancelRx}
              >
                Confirm Cancellation
              </Button>
            </div>
          </div>
        </Dialog>
      </div>
    );
  }

  // ──────────────────────────────────────────────────────────────────────────
  // EDIT / CONSULTATION MODE
  // ──────────────────────────────────────────────────────────────────────────
  const labSuggestions = LAB_TEST_SUGGESTIONS.filter(
    (t) => t.toLowerCase().includes(labSearch.toLowerCase()) && !labTests.includes(t)
  );

  return (
    <div className="pb-36 sm:pb-24 pb-safe space-y-3 min-w-0">
      {/* Compact Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={handleBackToQueue}
            className="h-9 px-2.5 flex items-center gap-1 rounded-[var(--r-control)] bg-white border border-[var(--line-soft)] text-xs font-semibold cursor-pointer shrink-0"
          >
            <ArrowLeft size={14} />
            <span>Queue</span>
          </button>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="text-base sm:text-xl font-bold text-[var(--text-strong)]">
                {uaid
                  ? `IP Rx · ${uaid}${stayDayNumber ? ` (Day ${stayDayNumber})` : ''}`
                  : 'Prescription'}
              </h1>
              {autoDateLabel && (
                <span className="inline-flex items-center gap-1 text-[10.5px] font-semibold px-2 py-0.5 rounded-full bg-white border border-[var(--line-soft)] text-[var(--text-strong)]">
                  <Calendar size={11} className="text-[var(--green-700)]" />
                  {autoDateLabel}
                </span>
              )}
              {localDraftSavedAt ? (
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-900">
                  Draft {new Date(localDraftSavedAt).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}
                </span>
              ) : (
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 uppercase">
                  {isAmending ? 'Amending' : rxStatus}
                </span>
              )}
            </div>
            <p className="text-xs text-[var(--text-muted)] break-words">
              <strong>{resolvedPatientName}</strong>
              {(resolvedAge > 0 || resolvedGender || resolvedUhid !== '—') && (
                <>
                  {' '}
                  (
                  {[
                    resolvedAge > 0 ? `${resolvedAge}y` : '',
                    resolvedGender || '',
                    resolvedUhid !== '—' ? resolvedUhid : '',
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                  )
                </>
              )}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:flex items-center gap-1.5 w-full sm:w-auto">
          <Button
            type="button"
            size="sm"
            variant="secondary"
            icon={<History size={13} />}
            className="w-full sm:w-auto"
            onClick={() => setShowPreviousRxModal(true)}
          >
            Previous Rx ({previousPatientPrescriptions.length})
          </Button>
          <Button
            type="button"
            size="sm"
            variant="secondary"
            icon={<Bookmark size={13} />}
            className="w-full sm:w-auto"
            onClick={() => setShowTemplatesModal(true)}
          >
            Templates ({templates.length})
          </Button>
        </div>
      </div>

      {/* Standalone Patient Entry / Registration directly in Doctor Portal */}
      {!visitId && !patientIdParam && !uaid && !hasExplicitUrlPatient && (
        <Card className="!p-3 sm:!p-3.5 border-[var(--green-600)]/20">
          {registeredContext ? (
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-900 font-bold text-[10px]">
                  REGISTERED
                </span>
                <strong className="text-[var(--text-strong)]">{registeredContext.patient.name}</strong>
                <span className="text-[var(--text-muted)]">
                  {registeredContext.patient.age}y · {registeredContext.patient.gender} · UHID:{' '}
                  <strong className="font-mono text-[var(--text-strong)]">{registeredContext.patient.uhid}</strong>
                </span>
              </div>
              {autoDateLabel && (
                <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[var(--text-muted)]">
                  <Calendar size={12} /> {autoDateLabel}
                </span>
              )}
            </div>
          ) : (
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-bold text-[var(--text-strong)]">
                  Patient Registration (Auto Date · Auto UHID)
                </p>
                {patients.length > 0 && (
                  <div className="inline-flex rounded-[var(--r-pill)] bg-[var(--bg-tile)] p-0.5 border border-[var(--line-soft)] text-[11px]">
                    <button
                      type="button"
                      onClick={() => {
                        setPatientEntryMode('new');
                        setManualPatientId('');
                      }}
                      className={clsx(
                        'px-2.5 py-1 rounded-[var(--r-pill)] font-semibold cursor-pointer transition-colors',
                        patientEntryMode === 'new'
                          ? 'bg-[var(--green-900)] text-white'
                          : 'text-[var(--text-muted)] hover:text-[var(--text-strong)]'
                      )}
                    >
                      New Patient
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setPatientEntryMode('existing');
                        setQuickErrors({});
                      }}
                      className={clsx(
                        'px-2.5 py-1 rounded-[var(--r-pill)] font-semibold cursor-pointer transition-colors',
                        patientEntryMode === 'existing'
                          ? 'bg-[var(--green-900)] text-white'
                          : 'text-[var(--text-muted)] hover:text-[var(--text-strong)]'
                      )}
                    >
                      Existing ({patients.length})
                    </button>
                  </div>
                )}
              </div>

              {patientEntryMode === 'new' ? (
                <QuickPatientFields
                  name={quickName}
                  age={quickAge}
                  gender={quickGender}
                  autoDateLabel={autoDateLabel}
                  errors={quickErrors}
                  disabled={isLocked}
                  onNameChange={(val) => {
                    setQuickName(val);
                    if (quickErrors.name) setQuickErrors((prev) => ({ ...prev, name: '' }));
                    markDirty();
                  }}
                  onAgeChange={(val) => {
                    setQuickAge(val);
                    if (quickErrors.age) setQuickErrors((prev) => ({ ...prev, age: '' }));
                    markDirty();
                  }}
                  onGenderChange={(g) => {
                    setQuickGender(g);
                    if (quickErrors.gender) setQuickErrors((prev) => ({ ...prev, gender: '' }));
                    markDirty();
                  }}
                />
              ) : (
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-[var(--text-muted)]">Select Existing Patient *</span>
                  <select
                    value={manualPatientId}
                    onChange={(e) => {
                      setManualPatientId(e.target.value);
                      markDirty();
                    }}
                    className="h-10 sm:h-9 w-full sm:w-80 rounded-[var(--r-control)] border border-[var(--line-soft)] bg-white px-2.5 text-base sm:text-xs font-semibold"
                  >
                    <option value="">-- Choose a patient --</option>
                    {patients.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} ({p.uhid} · {p.age}y{p.gender ? ` · ${p.gender}` : ''})
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>
          )}
        </Card>
      )}

      {/* Card 1: Diagnosis (Larger) + Inline Allergy Status */}
      <Card className="!p-3">
        <div className="flex flex-col lg:flex-row lg:items-center gap-2.5 text-xs min-w-0">
          <div className="flex-1 min-w-0 flex flex-col sm:flex-row sm:items-center gap-1 sm:gap-2">
            <label htmlFor="rx-diagnosis" className="text-xs sm:text-sm font-bold text-[var(--text-strong)] shrink-0">
              Diagnosis:
            </label>
            <input
              id="rx-diagnosis"
              type="text"
              value={diagnosis}
              disabled={isLocked}
              onChange={(e) => {
                setDiagnosis(e.target.value);
                markDirty();
              }}
              placeholder="Optional diagnosis..."
              className="h-11 sm:h-10 w-full min-w-0 rounded-[var(--r-control)] border border-[var(--line-soft)] bg-white px-3 text-base sm:text-sm font-semibold focus:outline-none focus:border-[var(--green-600)]"
            />
          </div>

          <div className="flex items-center gap-1.5 flex-wrap">
            <ShieldAlert size={14} className={allergyStatus === 'documented' ? 'text-red-600 shrink-0' : 'text-[var(--green-700)] shrink-0'} />
            <span className="text-[11px] font-bold text-[var(--text-strong)]">Allergy:</span>
            {(
              [
                { id: 'not_recorded', label: 'Not Recorded' },
                { id: 'no_known_allergies', label: 'NKDA' },
                { id: 'documented', label: 'Documented' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                disabled={isLocked}
                onClick={() => {
                  setAllergyStatus(opt.id);
                  markDirty();
                }}
                className={clsx(
                  'px-2.5 py-1 rounded-[var(--r-pill)] font-semibold border cursor-pointer text-[11px]',
                  allergyStatus === opt.id
                    ? opt.id === 'documented'
                      ? 'bg-red-700 text-white border-red-700'
                      : 'bg-[var(--green-900)] text-white border-[var(--green-900)]'
                    : 'bg-white text-[var(--text-muted)] border-[var(--line-soft)] hover:border-[var(--green-600)]'
                )}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {allergyStatus === 'documented' && (
          <div className="space-y-2 pt-2 mt-2 border-t border-[var(--line-soft)] text-xs">
            {allergies.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {allergies.map((a) => (
                  <span
                    key={a.id}
                    className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-red-50 border border-red-200 text-red-900 font-semibold text-[11px]"
                  >
                    <span>
                      {a.allergen_name}
                      {a.reaction ? ` (${a.reaction})` : ''} · {a.severity}
                    </span>
                    {!isLocked && (
                      <button
                        type="button"
                        onClick={() => {
                          setAllergies((prev) => prev.filter((x) => x.id !== a.id));
                          markDirty();
                        }}
                        className="text-red-700 hover:text-red-950 cursor-pointer"
                      >
                        <X size={11} />
                      </button>
                    )}
                  </span>
                ))}
              </div>
            )}

            {!isLocked && (
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                <input
                  type="text"
                  value={newAllergen}
                  onChange={(e) => setNewAllergen(e.target.value)}
                  placeholder="Allergen (e.g. Penicillin, Diclofenac, Sulfa)"
                  className="sm:col-span-5 h-10 sm:h-8 rounded-[var(--r-control)] border border-[var(--line-soft)] px-2.5 text-base sm:text-xs"
                />
                <input
                  type="text"
                  value={newAllergyReaction}
                  onChange={(e) => setNewAllergyReaction(e.target.value)}
                  placeholder="Reaction (optional)"
                  className="sm:col-span-4 h-10 sm:h-8 rounded-[var(--r-control)] border border-[var(--line-soft)] px-2.5 text-base sm:text-xs"
                />
                <select
                  value={newAllergySeverity}
                  onChange={(e) => setNewAllergySeverity(e.target.value as any)}
                  className="sm:col-span-2 h-10 sm:h-8 rounded-[var(--r-control)] border border-[var(--line-soft)] bg-white px-2 text-base sm:text-xs"
                >
                  <option value="mild">Mild</option>
                  <option value="moderate">Moderate</option>
                  <option value="severe">Severe</option>
                </select>
                <Button
                  type="button"
                  size="sm"
                  disabled={!newAllergen.trim()}
                  onClick={() => {
                    setAllergies((prev) => [
                      ...prev,
                      {
                        id: generateUUID(),
                        patient_id: resolvedPatientId,
                        allergen_name: newAllergen.trim(),
                        reaction: newAllergyReaction.trim() || undefined,
                        severity: newAllergySeverity,
                        status: 'active',
                        created_at: new Date().toISOString(),
                      },
                    ]);
                    setNewAllergen('');
                    setNewAllergyReaction('');
                    markDirty();
                  }}
                >
                  Add
                </Button>
              </div>
            )}
          </div>
        )}
      </Card>

      {/* Card 2: Fast Medications Builder */}
      <Card className="!p-3 sm:!p-3.5 space-y-2.5">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-bold text-[var(--text-strong)]">
            ℞ Medications ({items.length})
          </h2>
        </div>

        {!isLocked && (
          <MedicineSearchPanel
            addedDrugIds={items.map((i) => i.drugId || '').filter(Boolean)}
            savedCatalog={savedMedicines}
            onSelectProduct={handleSelectProduct}
            onAddCustom={handleAddCustom}
            onSaveToDatabase={handleSaveMedicineToDatabase}
            onDeleteFromDatabase={handleDeleteSavedMedicine}
            disabled={isLocked}
          />
        )}

        {items.length === 0 ? (
          <div className="text-center py-5 text-xs text-[var(--text-muted)] border border-dashed border-[var(--line-soft)] rounded-[var(--r-tile)]">
            <Stethoscope size={18} className="mx-auto mb-1 opacity-60" />
            Select a category tab or search above to add medicines.
          </div>
        ) : (
          <div className="space-y-2">
            {items.map((it, idx) => (
              <DynamicMedicationCard
                key={it.id}
                item={it}
                index={idx}
                total={items.length}
                showErrors={showValidationErrors}
                issues={[
                  ...validation.errors.filter((e) => e.itemId === it.id),
                  ...validation.warnings.filter((w) => w.itemId === it.id),
                ]}
                disabled={isLocked}
                onChange={(updated) => {
                  setItems((prev) => prev.map((x) => (x.id === it.id ? updated : x)));
                  markDirty();
                }}
                onMoveUp={() => moveItem(idx, -1)}
                onMoveDown={() => moveItem(idx, 1)}
                onRemove={() => {
                  setItems((prev) => prev.filter((x) => x.id !== it.id));
                  markDirty();
                }}
              />
            ))}
          </div>
        )}
      </Card>

      {/* Card 3: Investigations, Advice, Stamps & Follow-Up */}
      <Card className="!p-3 sm:!p-3.5 space-y-2.5 text-xs">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {/* Investigations */}
          <div className="space-y-1.5">
            <label className="block text-[11px] font-bold text-[var(--text-strong)]">
              Investigations ({labTests.length})
            </label>
            <div className="relative">
              <Search size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-[var(--text-faint)]" />
              <input
                type="text"
                disabled={isLocked}
                value={labSearch}
                onChange={(e) => setLabSearch(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && labSearch.trim()) {
                    e.preventDefault();
                    if (!labTests.includes(labSearch.trim())) {
                      setLabTests((prev) => [...prev, labSearch.trim()]);
                      markDirty();
                    }
                    setLabSearch('');
                  }
                }}
                placeholder="Type & press Enter (e.g. CBC, X-Ray, HbA1c)..."
                className="h-10 sm:h-9 w-full min-w-0 rounded-[var(--r-control)] border border-[var(--line-soft)] pl-8 pr-2.5 text-base sm:text-xs"
              />
            </div>
            {labSearch && labSuggestions.length > 0 && (
              <div className="flex flex-wrap gap-1">
                {labSuggestions.slice(0, 5).map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => {
                      setLabTests((prev) => [...prev, t]);
                      setLabSearch('');
                      markDirty();
                    }}
                    className="text-[11px] px-2 py-0.5 rounded-full bg-[var(--bg-tile)] border border-[var(--line-soft)] hover:border-[var(--green-600)] cursor-pointer inline-flex items-center gap-1"
                  >
                    <Plus size={11} /> {t}
                  </button>
                ))}
              </div>
            )}
            {labTests.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {labTests.map((t) => (
                  <span
                    key={t}
                    className="inline-flex items-center gap-1 bg-[var(--sage-100)] text-[var(--green-900)] px-2.5 py-0.5 rounded-full text-[11px] font-medium"
                  >
                    {t}
                    {!isLocked && (
                      <button
                        type="button"
                        onClick={() => {
                          setLabTests((prev) => prev.filter((x) => x !== t));
                          markDirty();
                        }}
                        className="cursor-pointer hover:text-red-700"
                      >
                        <X size={11} />
                      </button>
                    )}
                  </span>
                ))}
              </div>
            )}
          </div>

          {/* Clinical Advice */}
          <div>
            <Textarea
              label="Clinical Advice"
              value={advice}
              disabled={isLocked}
              onChange={(e) => {
                setAdvice(e.target.value);
                markDirty();
              }}
              placeholder="Optional consultation advice..."
              rows={2}
            />
          </div>
        </div>

        {/* Follow-Up + Stamps Row */}
        <div className="pt-2 border-t border-[var(--line-soft)] flex flex-col lg:flex-row lg:items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-bold text-[var(--text-strong)] mr-0.5">Follow-Up:</span>
            {[
              { label: '+3d', days: 3 },
              { label: '+5d', days: 5 },
              { label: '+7d', days: 7 },
              { label: '+10d', days: 10 },
              { label: '+14d', days: 14 },
              { label: '+30d', days: 30 },
            ].map((preset) => {
              const d = new Date();
              d.setDate(d.getDate() + preset.days);
              const y = d.getFullYear();
              const m = String(d.getMonth() + 1).padStart(2, '0');
              const day = String(d.getDate()).padStart(2, '0');
              const isoLocal = `${y}-${m}-${day}`;
              const active = followUpDate === isoLocal;
              return (
                <button
                  key={preset.label}
                  type="button"
                  disabled={isLocked}
                  onClick={() => {
                    setFollowUpDate(isoLocal);
                    markDirty();
                  }}
                  className={clsx(
                    'text-[11px] px-2 py-1 rounded-[var(--r-pill)] font-semibold border transition-colors cursor-pointer',
                    active
                      ? 'bg-[var(--green-900)] text-white border-[var(--green-900)]'
                      : 'bg-white text-[var(--text-muted)] border-[var(--line-soft)] hover:border-[var(--green-600)]'
                  )}
                >
                  {preset.label}
                </button>
              );
            })}
            <div className="grid grid-cols-1 sm:flex sm:items-center gap-2 w-full sm:w-auto">
              <input
                id="rx-followup-date"
                type="date"
                disabled={isLocked}
                value={followUpDate}
                onChange={(e) => {
                  setFollowUpDate(e.target.value);
                  markDirty();
                }}
                className="h-10 sm:h-8 w-full sm:w-auto min-w-0 rounded-[var(--r-control)] border border-[var(--line-soft)] px-2 text-base sm:text-xs bg-white"
              />
              <input
                type="text"
                disabled={isLocked}
                value={followUpInstructions}
                onChange={(e) => {
                  setFollowUpInstructions(e.target.value);
                  markDirty();
                }}
                placeholder="Follow-up note..."
                className="h-10 sm:h-8 w-full sm:w-44 min-w-0 rounded-[var(--r-control)] border border-[var(--line-soft)] px-2.5 text-base sm:text-xs bg-white"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {[
              { key: 'avoid', label: 'AVOID', val: stampAvoid, set: setStampAvoid },
              { key: 'nomassage', label: 'No Massage', val: stampNoMassage, set: setStampNoMassage },
              { key: 'allergy', label: 'Allergy Alert', val: stampAllergyAlert, set: setStampAllergyAlert },
            ].map((s) => (
              <button
                key={s.key}
                type="button"
                disabled={isLocked}
                onClick={() => {
                  s.set((v) => !v);
                  markDirty();
                }}
                className={clsx(
                  'px-2.5 py-1 rounded-[var(--r-pill)] border text-[11px] font-semibold cursor-pointer',
                  s.val
                    ? 'bg-[var(--sage-100)] border-[var(--green-800)] text-[var(--green-900)]'
                    : 'bg-white border-[var(--line-soft)] text-[var(--text-muted)]'
                )}
              >
                {s.val ? '✓ ' : '+ '}
                {s.label}
              </button>
            ))}

            <button
              type="button"
              onClick={() => setShowMoreNotes((v) => !v)}
              className="px-2.5 py-1 rounded-[var(--r-pill)] border border-[var(--line-soft)] bg-[var(--bg-tile)] text-[11px] font-semibold text-[var(--text-muted)] hover:text-[var(--text-strong)] cursor-pointer"
            >
              {showMoreNotes ? 'Hide Notes' : '+ Restrictions / Footnote'}
            </button>
          </div>
        </div>

        {showMoreNotes && (
          <div className="pt-2 border-t border-[var(--line-soft)] grid grid-cols-1 md:grid-cols-2 gap-3">
            <Textarea
              label="Activity Restrictions"
              value={activityRestrictions}
              disabled={isLocked}
              onChange={(e) => {
                setActivityRestrictions(e.target.value);
                markDirty();
              }}
              placeholder="Optional activity restrictions or limb care..."
              rows={2}
            />
            <Input
              label="Additional Footnote"
              value={additionalNote}
              disabled={isLocked}
              onChange={(e) => {
                setAdditionalNote(e.target.value);
                markDirty();
              }}
              placeholder="Optional footnote on prescription..."
            />
          </div>
        )}
      </Card>

      {/* Alerts & Validation Summary (Only Shown When Submitted Invalid or Critical Warning Exists) */}
      {(saveError || (showValidationErrors && validation.errors.length > 0) || criticalWarnings.length > 0) && (
        <Card className="!p-3">
          <div className="space-y-2 text-xs">
            {saveError && (
              <div className="p-2.5 rounded-[var(--r-control)] bg-red-50 border border-red-300 text-red-900 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <AlertTriangle size={15} className="shrink-0" />
                  <span className="font-semibold">{saveError}</span>
                </div>
                <Button
                  size="sm"
                  variant="danger"
                  icon={<RotateCcw size={12} />}
                  onClick={() => persistPrescription(isAmending ? 'amended' : 'finalised')}
                >
                  Retry
                </Button>
              </div>
            )}

            {showValidationErrors && validation.errors.length > 0 && (
              <div className="p-2.5 rounded-[var(--r-control)] bg-red-50 border border-red-200 space-y-1">
                <p className="font-bold text-red-900 flex items-center gap-1.5">
                  <Lock size={13} /> Complete Required Fields ({validation.errors.length})
                </p>
                <ul className="list-disc list-inside text-red-800 space-y-0.5">
                  {validation.errors.map((e, i) => (
                    <li key={`${e.code}-${i}`}>{e.message}</li>
                  ))}
                </ul>
              </div>
            )}

            {criticalWarnings.length > 0 && (
              <div className="p-2.5 rounded-[var(--r-control)] bg-amber-50 border border-amber-200 space-y-2">
                <p className="font-bold text-amber-950 flex items-center gap-1.5">
                  <AlertTriangle size={13} /> Clinical Safety Alert ({criticalWarnings.length})
                </p>
                <ul className="list-disc list-inside text-amber-900 space-y-0.5">
                  {criticalWarnings.map((w, i) => (
                    <li key={`${w.code}-${i}`}>{w.message}</li>
                  ))}
                </ul>
                {hasAllergyAlert && (
                  <Input
                    label="Documented Allergy Override Justification * (Required to finalise)"
                    value={warningOverrideReason}
                    onChange={(e) => setWarningOverrideReason(e.target.value)}
                    placeholder="Document clinical rationale for overriding patient allergy warning..."
                  />
                )}
              </div>
            )}
          </div>
        </Card>
      )}

      {/* Fixed Bottom Action Bar */}
      <div className="fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-[var(--line-soft)] px-3 py-2.5 sm:p-3 pb-safe shadow-[var(--shadow-float)]">
        <div className="max-w-5xl mx-auto flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2">
          <div className="hidden sm:block text-xs text-[var(--text-muted)]">
            <strong className="text-[var(--text-strong)]">
              {uaid ? `UAID ${uaid}` : resolvedPatientName}
            </strong>{' '}
            · {items.length} meds · {labTests.length} tests
          </div>

          <div className="grid grid-cols-2 sm:flex sm:items-center sm:flex-wrap sm:justify-end gap-1.5 sm:gap-2">
            <Button
              type="button"
              size="sm"
              variant="secondary"
              icon={<Save size={14} />}
              loading={isSaving}
              disabled={isSaving || isLocked}
              className="w-full sm:w-auto"
              onClick={() => persistPrescription('draft')}
            >
              Save Draft
            </Button>

            <Button
              type="button"
              size="sm"
              variant="secondary"
              icon={<Eye size={14} />}
              className="w-full sm:w-auto"
              onClick={() => setMode('preview')}
            >
              Preview Rx
            </Button>

            <Button
              type="button"
              size="sm"
              variant="secondary"
              icon={<Printer size={14} />}
              loading={isSaving}
              disabled={isSaving}
              className="w-full sm:w-auto"
              onClick={() =>
                persistPrescription(isAmending ? 'amended' : 'finalised', {
                  openPreview: true,
                  triggerPrint: true,
                })
              }
            >
              Finalise &amp; Print
            </Button>

            <Button
              type="button"
              size="sm"
              variant="primary"
              icon={<CheckCircle size={14} />}
              loading={isSaving}
              disabled={isSaving}
              className="w-full sm:w-auto"
              onClick={() =>
                persistPrescription(isAmending ? 'amended' : 'finalised', { openPreview: true })
              }
            >
              {isAmending ? 'Save Amendment' : 'Finalise Rx'}
            </Button>
          </div>
        </div>
      </div>

      {/* Previous Prescriptions & Doctor Templates Modals */}
      <PreviousRxModal
        open={showPreviousRxModal}
        onClose={() => setShowPreviousRxModal(false)}
        previousPrescriptions={previousPatientPrescriptions}
        onCopyItemsForReview={(rx, copiedItems) => {
          setItems((prev) => [
            ...prev,
            ...copiedItems.map((it, idx) => ({
              ...it,
              id: generateUUID(),
              sortOrder: prev.length + idx,
              needsReview: true,
            })),
          ]);
          if (!diagnosis && rx.diagnosis) setDiagnosis(rx.diagnosis);
          markDirty();
          toast.info('Copied previous items — review each flagged item before finalising.');
        }}
      />

      <DoctorTemplatesModal
        open={showTemplatesModal}
        onClose={() => setShowTemplatesModal(false)}
        templates={templates}
        onApplyTemplate={(tpl) => {
          if (tpl.diagnosis && !diagnosis) {
            setDiagnosis(tpl.diagnosis);
            if (tpl.diagnosis_type) setDiagnosisType(tpl.diagnosis_type);
          }
          if (tpl.advice) {
            setAdvice((prev) => (prev.trim() ? `${prev}\n${tpl.advice}` : tpl.advice || ''));
          }
          if (tpl.activity_restrictions) {
            setActivityRestrictions((prev) =>
              prev.trim() ? `${prev}\n${tpl.activity_restrictions}` : tpl.activity_restrictions || ''
            );
          }
          if (Array.isArray(tpl.items_snapshot) && tpl.items_snapshot.length > 0) {
            setItems((prev) => [
              ...prev,
              ...tpl.items_snapshot.map((it, idx) => ({
                ...it,
                id: generateUUID(),
                sortOrder: prev.length + idx,
                needsReview: true,
              })),
            ]);
          }
          if (Array.isArray(tpl.lab_tests) && tpl.lab_tests.length > 0) {
            setLabTests((prev) => Array.from(new Set([...prev, ...tpl.lab_tests])));
          }
          markDirty();
          toast.info(`Applied template "${tpl.name}". Review all items for this patient.`);
        }}
        onSaveCurrentAsTemplate={async (name, templateType) => {
          const saved = await saveTemplateApi({
            name,
            template_type: templateType,
            diagnosis: templateType === 'prescription' ? diagnosis || undefined : undefined,
            diagnosis_type: templateType === 'prescription' ? diagnosisType : undefined,
            advice: templateType === 'advice' || templateType === 'prescription' ? advice || undefined : undefined,
            activity_restrictions:
              templateType === 'restriction' || templateType === 'prescription'
                ? activityRestrictions || undefined
                : undefined,
            items_snapshot: templateType === 'prescription' ? items : [],
            lab_tests: templateType === 'prescription' ? labTests : [],
          });
          setTemplates((prev) => [saved, ...prev]);
          toast.success(`Saved template "${name}".`);
        }}
        onDeleteTemplate={async (id) => {
          await deleteTemplateApi(id);
          setTemplates((prev) => prev.filter((t) => t.id !== id));
          toast.info('Template deleted.');
        }}
      />

      {/* Unsaved Changes Confirmation Dialog */}
      <Dialog
        open={showDiscardConfirm}
        onClose={() => setShowDiscardConfirm(false)}
        title="Unsaved Prescription Changes"
        description="A local draft is autosaved on this device, but changes have not been persisted to the server."
        maxWidth="sm"
      >
        <div className="flex justify-end gap-2 pt-2">
          <Button size="sm" variant="secondary" onClick={() => setShowDiscardConfirm(false)}>
            Stay &amp; Edit
          </Button>
          <Button
            size="sm"
            variant="danger"
            onClick={() => {
              setShowDiscardConfirm(false);
              router.push('/doctor');
            }}
          >
            Leave Without Saving to Server
          </Button>
        </div>
      </Dialog>
    </div>
  );
}
