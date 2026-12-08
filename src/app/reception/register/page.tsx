'use client';

import { useState, useEffect, useRef, useCallback } from 'react';
import {
  ArrowLeft,
  CheckCircle,
  MessageSquare,
  Plus,
  UserCheck,
  AlertCircle,
  Printer,
  Loader2,
  Users,
  UserPlus,
  Sparkles,
  Search,
} from 'lucide-react';
import Link from 'next/link';
import { Card, Button, Input, Select, Checkbox, Textarea, useToast } from '@/components/ui';
import { PageHeader } from '@/components/layout';
import { useDoctors, usePatients, useHospitalSettings } from '@/lib/query/hooks';
import { queryKeys } from '@/lib/query/keys';
import { useQueryClient } from '@tanstack/react-query';
import { fetchPatients } from '@/lib/api';
import { resolveClinicBranding } from '@/lib/clinic-branding';
import { registerPatientAndVisitAtomic } from '@/lib/api/mutations';
import { isValidIndianPhone, cleanIndianPhone, PATIENT_GENDERS, normalizePatientGender } from '@/lib/utils/validation';
import { recordAuditLog } from '@/lib/audit/logger';
import type { Patient, PatientGender, Visit } from '@/lib/types/database';

const BLOOD_GROUPS = [
  { value: 'A+', label: 'A+' },
  { value: 'A-', label: 'A-' },
  { value: 'B+', label: 'B+' },
  { value: 'B-', label: 'B-' },
  { value: 'O+', label: 'O+' },
  { value: 'O-', label: 'O-' },
  { value: 'AB+', label: 'AB+' },
  { value: 'AB-', label: 'AB-' },
];

interface FormState {
  name: string;
  age: string;
  gender: PatientGender | '';
  phone: string;
  uhidLookup: string;
  bloodGroup: string;
  hasBP: boolean;
  hasSugar: boolean;
  hasOther: boolean;
  otherCondition: string;
  doctorId: string;
}

type LookupStatus = 'idle' | 'searching' | 'single' | 'multiple' | 'new' | 'error';

export default function RegisterPatientPage() {
  const queryClient = useQueryClient();
  const toast = useToast();
  const { data: doctors = [] } = useDoctors();
  const { data: patients = [] } = usePatients();
  const { data: settings = { hospital_name: 'RADHAKRISHNA HOSPITAL' } as any } = useHospitalSettings();

  const doctorOptions = doctors.map((d) => ({
    value: d.id,
    label: `${d.full_name} (${d.specialization || 'Consultant'}) - ${d.consultation_room || 'OPD'}`,
  }));

  const [form, setForm] = useState<FormState>({
    name: '',
    age: '',
    gender: '',
    phone: '',
    uhidLookup: '',
    bloodGroup: '',
    hasBP: false,
    hasSugar: false,
    hasOther: false,
    otherCondition: '',
    doctorId: doctors[0]?.id || '',
  });

  const [matchedPatient, setMatchedPatient] = useState<Patient | null>(null);
  const [matchingPatients, setMatchingPatients] = useState<Patient[]>([]);
  const [lookupStatus, setLookupStatus] = useState<LookupStatus>('idle');
  const [lookupError, setLookupError] = useState('');
  const [forceNewPatient, setForceNewPatient] = useState(false);
  const [uhidMode, setUhidMode] = useState<'auto' | 'lookup'>('auto');

  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitError, setSubmitError] = useState('');
  const [createdResult, setCreatedResult] = useState<{ patient: Patient; visit: Visit } | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Refs for focusing the first invalid field and discarding stale async lookups
  const phoneInputRef = useRef<HTMLInputElement>(null);
  const nameInputRef = useRef<HTMLInputElement>(null);
  const ageInputRef = useRef<HTMLInputElement>(null);
  const genderFirstBtnRef = useRef<HTMLButtonElement>(null);
  const doctorSelectRef = useRef<HTMLSelectElement>(null);
  const lookupSeqRef = useRef(0);
  const doctorsRef = useRef(doctors);
  useEffect(() => {
    doctorsRef.current = doctors;
  }, [doctors]);
  const patientsRef = useRef<Patient[]>(patients);
  useEffect(() => {
    patientsRef.current = patients;
  }, [patients]);

  const resetRegistrationForm = useCallback(() => {
    lookupSeqRef.current += 1;
    setCreatedResult(null);
    setMatchedPatient(null);
    setMatchingPatients([]);
    setForceNewPatient(false);
    setUhidMode('auto');
    setLookupStatus('idle');
    setLookupError('');
    setErrors({});
    setSubmitError('');
    setForm({
      name: '',
      age: '',
      gender: '',
      phone: '',
      uhidLookup: '',
      bloodGroup: '',
      hasBP: false,
      hasSugar: false,
      hasOther: false,
      otherCondition: '',
      doctorId: doctorsRef.current[0]?.id || '',
    });
  }, []);

  // Ensure leaving /reception/register (including Next.js 16 <Activity> cache) always resets for next registration
  useEffect(() => {
    const handleResetEvent = () => resetRegistrationForm();
    window.addEventListener('hms:reset-registration', handleResetEvent);
    return () => {
      window.removeEventListener('hms:reset-registration', handleResetEvent);
      resetRegistrationForm();
    };
  }, [resetRegistrationForm]);

  const applySelectedPatient = useCallback((patient: Patient) => {
    setForceNewPatient(false);
    setMatchedPatient(patient);
    setLookupStatus('single');
    setForm((prev) => ({
      ...prev,
      name: patient.name,
      age: String(patient.age),
      gender: normalizePatientGender(patient.gender) || '',
      phone: cleanIndianPhone(patient.phone) || prev.phone,
      uhidLookup: patient.uhid,
      bloodGroup: patient.blood_group || '',
      hasBP: Boolean(patient.has_bp),
      hasSugar: Boolean(patient.has_sugar),
      hasOther: Boolean(patient.other_conditions),
      otherCondition: patient.other_conditions || '',
    }));
    setErrors((e) => {
      const next = { ...e };
      delete next.name;
      delete next.age;
      delete next.gender;
      delete next.phone;
      return next;
    });
  }, []);

  const switchToNewRegistration = useCallback(() => {
    setForceNewPatient(true);
    setMatchedPatient(null);
    setUhidMode('auto');
    setLookupStatus('new');
    setForm((prev) => ({
      ...prev,
      name: '',
      age: '',
      gender: '',
      uhidLookup: '',
      bloodGroup: '',
      hasBP: false,
      hasSugar: false,
      hasOther: false,
      otherCondition: '',
    }));
    setTimeout(() => nameInputRef.current?.focus(), 0);
  }, []);

  // Auto-lookup returning patient(s) by 10-digit phone or UHID with race-condition cancellation
  useEffect(() => {
    const cleanedPhone = cleanIndianPhone(form.phone);
    const cleanedUhid = form.uhidLookup.trim().toUpperCase();

    // Skip overriding while staff already explicitly picked a patient matching current query
    if (
      matchedPatient &&
      (matchedPatient.uhid.toUpperCase() === cleanedUhid ||
        cleanIndianPhone(matchedPatient.phone) === cleanedPhone)
    ) {
      return;
    }

    const shouldSearchPhone = cleanedPhone.length === 10;
    const shouldSearchUhid = cleanedUhid.length >= 4;

    if (!shouldSearchPhone && !shouldSearchUhid) {
      lookupSeqRef.current += 1;
      setMatchedPatient(null);
      setMatchingPatients([]);
      setLookupError('');
      setLookupStatus('idle');
      return;
    }

    if (forceNewPatient) {
      return;
    }

    const requestId = ++lookupSeqRef.current;
    setLookupStatus('searching');
    setLookupError('');

    const runLookup = async () => {
      const matchLocal = (list: Patient[]) => {
        const byId = new Map<string, Patient>();
        for (const p of list) {
          if (shouldSearchUhid && p.uhid.toUpperCase() === cleanedUhid) {
            byId.set(p.id, p);
          } else if (shouldSearchPhone && cleanIndianPhone(p.phone) === cleanedPhone) {
            byId.set(p.id, p);
          }
        }
        return Array.from(byId.values());
      };

      try {
        const searchTerm = shouldSearchUhid ? cleanedUhid : cleanedPhone;
        const remote = await fetchPatients(searchTerm);

        // Discard late result if staff changed phone or UHID while request was in flight
        if (lookupSeqRef.current !== requestId) return;

        const mergedMap = new Map<string, Patient>();
        for (const p of patientsRef.current) mergedMap.set(p.id, p);
        for (const p of remote) mergedMap.set(p.id, p);

        const matches = matchLocal(Array.from(mergedMap.values()));

        if (lookupSeqRef.current !== requestId) return;

        if (matches.length === 1) {
          setMatchingPatients(matches);
          applySelectedPatient(matches[0]);
        } else if (matches.length > 1) {
          // Shared family phone number: let staff choose exact patient by UHID or register new
          setMatchedPatient(null);
          setMatchingPatients(matches);
          setLookupStatus('multiple');
        } else {
          setMatchedPatient(null);
          setMatchingPatients([]);
          setLookupStatus('new');
        }
      } catch (err: any) {
        if (lookupSeqRef.current !== requestId) return;
        const localFallback = matchLocal(patientsRef.current);
        if (localFallback.length === 1) {
          setMatchingPatients(localFallback);
          applySelectedPatient(localFallback[0]);
        } else if (localFallback.length > 1) {
          setMatchedPatient(null);
          setMatchingPatients(localFallback);
          setLookupStatus('multiple');
        } else {
          setLookupStatus('error');
          setLookupError(err?.message || 'Could not query server directory right now.');
        }
      }
    };

    const timer = setTimeout(runLookup, 180);
    return () => clearTimeout(timer);
  }, [form.phone, form.uhidLookup, forceNewPatient, matchedPatient, applySelectedPatient]);

  // Auto-select first available doctor when doctors list loads
  useEffect(() => {
    if (!form.doctorId && doctors.length > 0) {
      setForm((f) => ({ ...f, doctorId: doctors[0].id }));
    }
  }, [doctors, form.doctorId]);

  function update<K extends keyof FormState>(key: K, value: FormState[K]) {
    if (key === 'phone' || key === 'uhidLookup') {
      setForceNewPatient(false);
      setMatchedPatient(null);
      setMatchingPatients([]);
    }
    setSubmitError('');
    setForm((f) => ({ ...f, [key]: value }));
    if (errors[key]) {
      setErrors((e) => {
        const next = { ...e };
        delete next[key];
        return next;
      });
    }
  }

  function validate(): boolean {
    const errs: Record<string, string> = {};
    const cleanedPhone = cleanIndianPhone(form.phone);
    if (!cleanedPhone) {
      errs.phone = '10-digit Indian mobile number is required.';
    } else if (!isValidIndianPhone(cleanedPhone)) {
      errs.phone = 'Enter a valid 10-digit Indian mobile number starting with 6, 7, 8, or 9.';
    }
    if (!form.name.trim()) {
      errs.name = 'Patient full name is required.';
    }
    if (!form.age || isNaN(Number(form.age)) || Number(form.age) < 0 || Number(form.age) > 120) {
      errs.age = 'Enter a valid age between 0 and 120.';
    }
    if (!form.gender) {
      errs.gender = 'Please select sex / gender.';
    }
    if (!form.doctorId) {
      errs.doctorId = 'Please select a consultant doctor.';
    }

    setErrors(errs);

    if (Object.keys(errs).length > 0) {
      // Move keyboard focus directly to the first invalid field
      if (errs.phone) phoneInputRef.current?.focus();
      else if (errs.name) nameInputRef.current?.focus();
      else if (errs.age) ageInputRef.current?.focus();
      else if (errs.gender) genderFirstBtnRef.current?.focus();
      else if (errs.doctorId) doctorSelectRef.current?.focus();
      return false;
    }

    return true;
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (isSubmitting || !validate()) return;
    setIsSubmitting(true);
    setSubmitError('');

    try {
      const cleanedPhone = cleanIndianPhone(form.phone);
      const res = await registerPatientAndVisitAtomic({
        name: form.name.trim(),
        age: Number(form.age),
        gender: form.gender || undefined,
        phone: cleanedPhone,
        doctorId: form.doctorId,
        bloodGroup: form.bloodGroup || undefined,
        hasBP: form.hasBP,
        hasSugar: form.hasSugar,
        otherConditions: form.hasOther ? form.otherCondition.trim() : undefined,
        uhid: matchedPatient?.uhid || (!forceNewPatient && uhidMode === 'lookup' ? form.uhidLookup.trim() || undefined : undefined),
        forceNewPatient: forceNewPatient || (!matchedPatient && matchingPatients.length > 0),
      });

      recordAuditLog({
        action: 'PATIENT_REGISTERED',
        entity_type: 'patient',
        entity_id: res.patient.id,
        user_name: 'Reception Desk',
        user_role: 'receptionist',
        details: `Registered OPD patient ${res.patient.name} (UHID: ${res.patient.uhid}, Token #${res.visit.token_number})`,
        new_data: {
          uhid: res.patient.uhid,
          name: res.patient.name,
          phone: cleanedPhone,
          age: res.patient.age,
          gender: res.patient.gender || form.gender || null,
          token: res.visit.token_number,
        },
      });

      queryClient.invalidateQueries({ queryKey: queryKeys.patients.all });
      queryClient.invalidateQueries({ queryKey: queryKeys.visits.all });

      toast.success(`Token #${String(res.visit.token_number).padStart(2, '0')} issued for ${res.patient.name}`);
      setCreatedResult(res);
    } catch (err: any) {
      const message = err?.message || 'Server error while saving patient. Please verify connection and retry.';
      console.error('Registration failed:', message);
      setSubmitError(message);
      toast.error(message);
    } finally {
      setIsSubmitting(false);
    }
  }

  const assignedDoctor = doctors.find((d) => d.id === (createdResult?.visit.doctor_id || form.doctorId));

  // ────────────────────────────────────────────────────────────────────────────
  // POST-REGISTRATION DISPLAY
  // Emphasises Token Number, Register next patient, and WhatsApp confirmation.
  // ────────────────────────────────────────────────────────────────────────────
  if (createdResult) {
    const doctorName = assignedDoctor?.full_name || 'Consultant Doctor';
    const room = assignedDoctor?.consultation_room || 'OPD Consultation Room';
    const tokenDisplay = String(createdResult.visit.token_number).padStart(2, '0');

    const waText = encodeURIComponent(
      `Namaste ${createdResult.patient.name}, your OPD token at ${settings.hospital_name} is #${tokenDisplay}.\n` +
      `Doctor: ${doctorName}\n` +
      `Room / Cabin: ${room}\n` +
      `Visit ID: ${createdResult.visit.visit_number} · UHID: ${createdResult.patient.uhid}\n` +
      `Please be seated in the waiting lobby. Thank you.`
    );
    const waUrl = `https://wa.me/91${createdResult.patient.phone}?text=${waText}`;

    return (
      <div className="py-4 sm:py-6 max-w-xl mx-auto">
        <div className="no-print">
          <PageHeader title="Patient Registered" subtitle="Token issued and added to the live doctor queue" />

          <Card className="text-center shadow-[var(--shadow-card)] border border-[var(--line-soft)]">
            <div className="flex flex-col items-center gap-4 py-3 sm:py-5">
              <div className="h-12 w-12 rounded-full bg-[var(--success-bg)] border border-[var(--success-border)] flex items-center justify-center shadow-2xs">
                <CheckCircle size={26} className="text-[var(--success)]" />
              </div>

              {/* Hero Token Display on Screen */}
              <div className="w-full flex flex-col items-center">
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-semibold uppercase tracking-wider bg-[var(--bg-tile)] border border-[var(--line-soft)] text-[var(--text-muted)]">
                  Daily Token Number
                </span>
                <div
                  data-testid="issued-token-number"
                  className="my-3 py-5 px-10 sm:px-14 bg-gradient-to-b from-[var(--green-50)] to-white border-2 border-[var(--green-600)] rounded-3xl shadow-sm inline-flex flex-col items-center justify-center ring-4 ring-[var(--green-100)]"
                >
                  <span className="text-7xl sm:text-8xl leading-none font-black tabular-nums text-[var(--green-900)] tracking-tight">
                    #{tokenDisplay}
                  </span>
                </div>
                <p className="text-base sm:text-lg font-bold text-[var(--text-strong)]">
                  Call Patient: <span className="text-[var(--green-800)]">{createdResult.patient.name}</span>
                </p>
                <p className="text-xs text-[var(--text-muted)] mt-1">
                  <strong className="text-[var(--text-strong)] font-semibold">{doctorName}</strong> · {room}
                </p>
              </div>

              {/* Patient & Visit Details Tile */}
              <div className="bg-[var(--bg-tile)] rounded-[var(--r-tile)] p-4 w-full text-left space-y-2.5 border border-[var(--line-soft)] text-xs">
                <div className="flex flex-wrap justify-between items-center gap-2 border-b border-[var(--line-soft)] pb-2.5">
                  <span className="font-bold text-sm text-[var(--text-strong)]">{createdResult.patient.name}</span>
                  <span className="text-[11px] font-mono font-bold text-[var(--green-800)] bg-white px-2.5 py-0.5 rounded-full border border-[var(--line-soft)]">
                    UHID: {createdResult.patient.uhid}
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-[var(--text-body)]">
                  <div>
                    <span className="text-[var(--text-muted)]">Age / Sex / Phone: </span>
                    <span className="font-semibold text-[var(--text-strong)]">
                      {createdResult.patient.age}y
                      {createdResult.patient.gender ? ` · ${createdResult.patient.gender}` : ''} ·{' '}
                      {createdResult.patient.phone}
                    </span>
                  </div>
                  <div>
                    <span className="text-[var(--text-muted)]">Blood Group: </span>
                    <span className="font-semibold text-[var(--text-strong)]">
                      {createdResult.patient.blood_group || 'Not recorded'}
                    </span>
                  </div>
                  <div>
                    <span className="text-[var(--text-muted)]">Visit Number: </span>
                    <span className="font-semibold font-mono text-[var(--text-strong)]">
                      {createdResult.visit.visit_number}
                    </span>
                  </div>
                  <div>
                    <span className="text-[var(--text-muted)]">Status: </span>
                    <span className="font-bold text-[var(--green-800)]">Waiting (#{tokenDisplay})</span>
                  </div>
                </div>
              </div>

              {/* Primary Next Steps: Register next patient + WhatsApp confirmation */}
              <div className="flex flex-col sm:flex-row gap-2.5 w-full">
                <Button
                  variant="primary"
                  size="lg"
                  icon={<Plus size={16} />}
                  className="flex-1 w-full justify-center min-h-[48px] font-semibold"
                  onClick={() => {
                    resetRegistrationForm();
                    setTimeout(() => phoneInputRef.current?.focus(), 0);
                  }}
                >
                  Register next patient
                </Button>
                <a
                  href={waUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex-1 flex items-center justify-center gap-2 min-h-[48px] px-4 rounded-[var(--r-control)] bg-[#25D366] hover:bg-[#20BD5A] text-white text-xs font-semibold shadow-xs transition-all cursor-pointer"
                >
                  <MessageSquare size={16} />
                  WhatsApp Confirmation
                </a>
              </div>

              {/* Secondary Utility Row */}
              <div className="flex flex-col sm:flex-row gap-2.5 w-full">
                <Button
                  variant="secondary"
                  icon={<Printer size={16} />}
                  className="flex-1 justify-center min-h-[44px]"
                  onClick={() => window.print()}
                  title="Print OPD Token Slip on 80mm/58mm Thermal POS or A4/A5 printer"
                >
                  Print Token Slip
                </Button>
                <Link
                  href="/reception"
                  onClick={() => resetRegistrationForm()}
                  className="flex-1 min-h-[44px] px-4 text-xs font-semibold rounded-[var(--r-control)] border border-[var(--line-soft)] bg-white text-[var(--text-body)] hover:bg-[var(--bg-tile)] transition-all flex items-center justify-center text-center cursor-pointer"
                >
                  Return to Reception Queue
                </Link>
              </div>
            </div>
          </Card>
        </div>

        {/* ── DEDICATED PRINTABLE TOKEN SLIP ── */}
        <div className="print-only printable-token-slip paper-thermal max-w-[76mm] mx-auto p-4 text-black font-mono text-center text-xs leading-normal bg-white">
          <div className="border-b border-dashed border-black pb-2 mb-2">
            <h2 className="font-bold text-sm uppercase">{resolveClinicBranding(settings).hospitalName}</h2>
            <p className="text-[9px] text-gray-700">{resolveClinicBranding(settings).address}</p>
            <p className="text-[9px] text-gray-700">Ph : {resolveClinicBranding(settings).phone}</p>
            <p className="text-[10px] font-bold uppercase mt-1 tracking-wider border-t border-dotted border-gray-400 pt-1">
              OPD APPOINTMENT TOKEN
            </p>
          </div>

          <div className="my-2 py-2 border-y-2 border-black">
            <p className="text-[9px] uppercase font-bold text-gray-700 tracking-wider">TOKEN NUMBER</p>
            <p className="text-4xl font-black tracking-tight">{tokenDisplay}</p>
          </div>

          <div className="text-left text-[10px] space-y-1 border-b border-dashed border-black pb-2 mb-2">
            <div><strong>Patient:</strong> {createdResult.patient.name}</div>
            <div>
              <strong>Age / Sex / Blood:</strong> {createdResult.patient.age}Y
              {createdResult.patient.gender ? ` / ${createdResult.patient.gender}` : ''} ·{' '}
              {createdResult.patient.blood_group || '—'}
            </div>
            <div><strong>UHID:</strong> <span className="font-mono">{createdResult.patient.uhid}</span></div>
            <div><strong>Phone:</strong> {createdResult.patient.phone}</div>
            <div><strong>Consultant:</strong> {doctorName}</div>
            <div><strong>Room:</strong> {room}</div>
            <div><strong>Date/Time:</strong> {new Date().toLocaleDateString('en-IN')} {new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}</div>
          </div>

          <div className="text-[9px] text-gray-700">
            <p>Please wait for your token to be called.</p>
            <p className="mt-1 font-bold">*** Thank You ***</p>
            <p className="text-[7.5px] text-gray-500 font-sans mt-1">Radha Krishna HMS · opti-x.in</p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <>
      <div className="flex items-center gap-3 mb-5">
        <Link
          href="/reception"
          onClick={() => resetRegistrationForm()}
          className="h-11 w-11 flex items-center justify-center rounded-[var(--r-control)] bg-white border border-[var(--line-soft)] text-[var(--text-strong)] hover:bg-[var(--bg-tile)] hover:border-[var(--green-600)] transition-all cursor-pointer shadow-xs shrink-0"
          title="Back to Reception Desk"
          aria-label="Back to Reception Desk"
        >
          <ArrowLeft size={18} />
        </Link>
        <PageHeader title="New OPD Registration" subtitle="Lookup existing records or register a new patient" />
      </div>

      {/* Lookup State Indicators */}
      <div aria-live="polite" className="space-y-3 mb-5">
        {lookupStatus === 'searching' && (
          <div className="flex items-center gap-2.5 bg-[var(--info-bg)] border border-[var(--info-border)] rounded-[var(--r-tile)] p-3.5 text-xs text-[var(--info-text)]">
            <Loader2 size={16} className="animate-spin shrink-0" />
            <span>Searching existing patients by phone or UHID...</span>
          </div>
        )}

        {lookupStatus === 'single' && matchedPatient && (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-[var(--success-bg)] border border-[var(--success-border)] rounded-[var(--r-tile)] p-4 text-xs text-[var(--success-text)]">
            <div className="flex items-start gap-2.5">
              <UserCheck size={18} className="shrink-0 mt-0.5 text-[var(--success)]" />
              <div>
                <strong>Returning Patient Found:</strong> {matchedPatient.name} ({matchedPatient.age}y) ·{' '}
                <span className="font-mono font-semibold">{matchedPatient.uhid}</span>.
                Demographics are pre-filled; submitting creates a new OPD visit token.
              </div>
            </div>
            <button
              type="button"
              onClick={switchToNewRegistration}
              className="shrink-0 px-3 py-2 rounded-[var(--r-control)] bg-white border border-[var(--success-border)] text-[var(--success-text)] font-semibold hover:bg-[var(--green-50)] transition-colors cursor-pointer"
            >
              Register Family Member Instead
            </button>
          </div>
        )}

        {lookupStatus === 'multiple' && matchingPatients.length > 1 && (
          <div className="bg-[var(--warning-bg)] border border-[var(--warning-border)] rounded-[var(--r-tile)] p-4 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="flex items-start gap-2.5 text-xs text-[var(--warning-text)]">
                <Users size={18} className="shrink-0 mt-0.5 text-[var(--warning)]" />
                <div>
                  <strong>{matchingPatients.length} family members share phone {cleanIndianPhone(form.phone)}:</strong>
                  <p className="text-[11px] opacity-90 mt-0.5">
                    Select the exact patient below so existing records are preserved, or register a new family member.
                  </p>
                </div>
              </div>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                icon={<UserPlus size={14} />}
                onClick={switchToNewRegistration}
              >
                Register New Member
              </Button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {matchingPatients.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => applySelectedPatient(p)}
                  className="text-left p-3 rounded-[var(--r-control)] bg-white border border-[var(--line-soft)] hover:border-[var(--green-600)] hover:bg-[var(--green-50)] transition-all cursor-pointer flex items-center justify-between gap-2 min-h-[52px]"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-[var(--text-strong)] truncate">{p.name}</p>
                    <p className="text-[11px] text-[var(--text-muted)]">
                      {p.age} yrs{p.gender ? ` · ${p.gender}` : ''}{p.blood_group ? ` · ${p.blood_group}` : ''}
                    </p>
                  </div>
                  <span className="shrink-0 px-2 py-0.5 rounded-full text-[11px] font-mono font-bold bg-[var(--bg-tile)] border border-[var(--line-soft)] text-[var(--green-800)]">
                    {p.uhid}
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}

        {lookupStatus === 'new' && (
          <div className="flex items-center gap-2.5 bg-[var(--green-50)] border border-[var(--green-200)] rounded-[var(--r-tile)] p-3.5 text-xs text-[var(--green-800)]">
            <UserPlus size={16} className="shrink-0" />
            <span>
              {forceNewPatient
                ? 'Creating a brand-new UHID for a new family member on this phone number.'
                : 'No existing patient found — continue filling details below to register a new patient.'}
            </span>
          </div>
        )}

        {lookupStatus === 'error' && lookupError && (
          <div className="flex items-center gap-2.5 bg-[var(--warning-bg)] border border-[var(--warning-border)] rounded-[var(--r-tile)] p-3.5 text-xs text-[var(--warning-text)]">
            <AlertCircle size={16} className="shrink-0 text-[var(--warning)]" />
            <span>Directory lookup warning: {lookupError} You can still continue registering below.</span>
          </div>
        )}
      </div>

      <form onSubmit={handleSubmit} noValidate>
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          {/* Left Column: Patient Details */}
          <div className="lg:col-span-2 flex flex-col gap-5">
            <Card>
              <div className="flex items-center justify-between mb-4 pb-3 border-b border-[var(--line-soft)]">
                <div>
                  <h3 className="text-base sm:text-lg font-semibold text-[var(--text-strong)] font-[family-name:var(--font-heading)]">
                    1. Patient Identification &amp; Demographics
                  </h3>
                  <p className="text-xs text-[var(--text-muted)] mt-0.5">
                    Enter 10-digit mobile number to look up existing patients. New Hospital IDs (UHID) auto-generate automatically.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <Input
                  ref={phoneInputRef}
                  label="Mobile Phone Number *"
                  type="tel"
                  inputMode="tel"
                  autoComplete="tel"
                  placeholder="10-digit mobile number (e.g. 9876543210)"
                  value={form.phone}
                  onChange={(e) => update('phone', e.target.value.replace(/\D/g, '').slice(0, 10))}
                  error={errors.phone}
                  maxLength={10}
                  hint="Auto-lookup runs after 10 digits"
                />

                {uhidMode === 'lookup' && !matchedPatient ? (
                  <div className="flex flex-col gap-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <label htmlFor="uhid-lookup-input" className="text-[13px] font-medium text-[var(--text-strong)]">
                        UHID Lookup
                      </label>
                      <button
                        type="button"
                        onClick={() => {
                          setUhidMode('auto');
                          update('uhidLookup', '');
                        }}
                        className="text-[11px] font-semibold text-[var(--green-800)] hover:underline cursor-pointer"
                      >
                        Back to Auto-Generate
                      </button>
                    </div>
                    <input
                      id="uhid-lookup-input"
                      type="text"
                      placeholder="Enter existing UHID (e.g. H-1001)"
                      value={form.uhidLookup}
                      onChange={(e) => update('uhidLookup', e.target.value.toUpperCase())}
                      className="h-11 w-full rounded-[var(--r-control)] bg-white px-3 text-base sm:text-sm text-[var(--text-strong)] font-mono border border-[var(--line-soft)] shadow-2xs focus:outline-none focus:ring-2 focus:border-[var(--green-600)] focus:ring-[rgba(13,148,136,0.25)]"
                    />
                    <p className="text-xs text-[var(--text-muted)]">
                      Enter existing Hospital ID to load patient details
                    </p>
                  </div>
                ) : (
                  <div className="flex flex-col gap-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[13px] font-medium text-[var(--text-strong)]">
                        Hospital ID (UHID)
                      </span>
                      {!matchedPatient && (
                        <button
                          type="button"
                          onClick={() => setUhidMode('lookup')}
                          className="inline-flex items-center gap-1 text-[11px] font-semibold text-[var(--green-800)] hover:underline cursor-pointer"
                        >
                          <Search size={11} />
                          <span>Lookup Existing</span>
                        </button>
                      )}
                    </div>
                    <div
                      aria-live="polite"
                      className="h-11 w-full rounded-[var(--r-control)] bg-[var(--bg-tile)] border border-[var(--line-soft)] px-3 flex items-center justify-between gap-2"
                    >
                      {matchedPatient ? (
                        <>
                          <span className="font-mono text-sm font-bold text-[var(--green-900)]">
                            {matchedPatient.uhid}
                          </span>
                          <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-[var(--success-bg)] text-[var(--success-text)] border border-[var(--success-border)]">
                            Existing UHID
                          </span>
                        </>
                      ) : (
                        <>
                          <span className="text-xs sm:text-sm font-semibold text-[var(--text-strong)] flex items-center gap-1.5 min-w-0 truncate">
                            <Sparkles size={14} className="text-[var(--green-700)] shrink-0" />
                            <span>Auto-Generated (H-XXXX)</span>
                          </span>
                          <span className="text-[10.5px] font-bold px-2 py-0.5 rounded-full bg-[var(--sage-100)] text-[var(--green-900)] border border-[var(--sage-200)] shrink-0">
                            AUTO
                          </span>
                        </>
                      )}
                    </div>
                    <p className="text-xs text-[var(--text-muted)]">
                      {matchedPatient
                        ? 'Returning patient UHID preserved automatically'
                        : 'Unique Hospital ID is assigned automatically on registration'}
                    </p>
                  </div>
                )}

                <div className="sm:col-span-2">
                  <Input
                    ref={nameInputRef}
                    label="Full Name *"
                    placeholder="Enter patient's full name"
                    value={form.name}
                    onChange={(e) => update('name', e.target.value)}
                    error={errors.name}
                    autoComplete="name"
                  />
                </div>

                <Input
                  ref={ageInputRef}
                  label="Age (Years) *"
                  type="number"
                  inputMode="numeric"
                  placeholder="e.g. 35"
                  min={0}
                  max={120}
                  value={form.age}
                  onChange={(e) => update('age', e.target.value)}
                  error={errors.age}
                />

                <div className="flex flex-col gap-1.5 w-full">
                  <span id="reg-gender-label" className="text-xs font-medium text-[var(--text-strong)]">
                    Sex / Gender *
                  </span>
                  <div
                    role="group"
                    aria-labelledby="reg-gender-label"
                    aria-describedby={errors.gender ? 'reg-gender-error' : undefined}
                    className="grid grid-cols-3 gap-2"
                  >
                    {PATIENT_GENDERS.map((g, idx) => {
                      const isSelected = form.gender === g;
                      return (
                        <button
                          key={g}
                          ref={idx === 0 ? genderFirstBtnRef : undefined}
                          type="button"
                          aria-pressed={isSelected}
                          onClick={() => update('gender', g)}
                          className={`min-h-[44px] px-2 rounded-[var(--r-control)] text-xs font-semibold border transition-all cursor-pointer ${
                            isSelected
                              ? 'bg-[var(--green-900)] border-[var(--green-900)] text-white shadow-xs ring-2 ring-[var(--green-900)]/20'
                              : errors.gender
                              ? 'bg-white border-[var(--danger)] text-[var(--text-strong)] hover:bg-[var(--bg-tile)]'
                              : 'bg-[var(--bg-tile)] border-[var(--line-soft)] text-[var(--text-body)] hover:border-[var(--green-600)] hover:text-[var(--text-strong)]'
                          }`}
                        >
                          {g}
                        </button>
                      );
                    })}
                  </div>
                  {errors.gender && (
                    <span id="reg-gender-error" role="alert" className="text-[11px] font-medium text-[var(--danger)]">
                      {errors.gender}
                    </span>
                  )}
                </div>

                <Select
                  label="Blood Group (Optional)"
                  placeholder="Select blood group"
                  options={BLOOD_GROUPS}
                  value={form.bloodGroup}
                  onChange={(e) => update('bloodGroup', (e.target as HTMLSelectElement).value)}
                />
              </div>
            </Card>

            <Card>
              <div className="mb-4 pb-3 border-b border-[var(--line-soft)]">
                <h3 className="text-base sm:text-lg font-semibold text-[var(--text-strong)] font-[family-name:var(--font-heading)]">
                  2. Medical Flags &amp; Comorbidities
                </h3>
                <p className="text-xs text-[var(--text-muted)] mt-0.5">
                  Flags appear prominently on the doctor&apos;s consultation screen.
                </p>
              </div>

              <div className="flex flex-col gap-3">
                <div className="p-3 rounded-[var(--r-tile)] bg-[var(--bg-tile)] border border-[var(--line-soft)] hover:border-[var(--green-600)]/40 transition-colors">
                  <Checkbox
                    label="Blood Pressure (Hypertension)"
                    checked={form.hasBP}
                    onChange={(e) => update('hasBP', e.target.checked)}
                  />
                </div>
                <div className="p-3 rounded-[var(--r-tile)] bg-[var(--bg-tile)] border border-[var(--line-soft)] hover:border-[var(--green-600)]/40 transition-colors">
                  <Checkbox
                    label="Diabetes / Blood Sugar"
                    checked={form.hasSugar}
                    onChange={(e) => update('hasSugar', e.target.checked)}
                  />
                </div>
                <div className="p-3 rounded-[var(--r-tile)] bg-[var(--bg-tile)] border border-[var(--line-soft)] hover:border-[var(--green-600)]/40 transition-colors">
                  <Checkbox
                    label="Other existing medical conditions or allergies"
                    checked={form.hasOther}
                    onChange={(e) => update('hasOther', e.target.checked)}
                  />
                </div>
                {form.hasOther && (
                  <div className="ml-2 sm:ml-4 pl-3 border-l-2 border-[var(--green-600)]">
                    <Textarea
                      label="Condition or Allergy Notes"
                      placeholder="Specify conditions, known drug allergies or medical notes..."
                      value={form.otherCondition}
                      onChange={(e) => update('otherCondition', e.target.value)}
                      rows={2}
                    />
                  </div>
                )}
              </div>
            </Card>
          </div>

          {/* Right Column: Doctor Assignment & Register CTA */}
          <div className="flex flex-col gap-5">
            <Card>
              <div className="mb-4 pb-3 border-b border-[var(--line-soft)]">
                <h3 className="text-base sm:text-lg font-semibold text-[var(--text-strong)] font-[family-name:var(--font-heading)]">
                  3. Consultant Doctor
                </h3>
                <p className="text-xs text-[var(--text-muted)] mt-0.5">
                  Assign doctor to immediately queue this patient.
                </p>
              </div>

              <div className="flex flex-col gap-3.5">
                {doctorOptions.length === 0 ? (
                  <div className="bg-[var(--warning-bg)] border border-[var(--warning-border)] p-3.5 rounded-[var(--r-control)] text-xs space-y-2">
                    <p className="font-semibold flex items-center gap-1.5 text-[var(--warning-text)]">
                      <AlertCircle size={14} className="text-[var(--warning)] shrink-0" />
                      No Doctors Available
                    </p>
                    <p className="text-[var(--text-muted)]">
                      Please configure a consultant doctor in Admin / Settings before issuing OPD tokens.
                    </p>
                  </div>
                ) : (
                  <Select
                    ref={doctorSelectRef}
                    label="Select Consultant *"
                    options={doctorOptions}
                    value={form.doctorId}
                    onChange={(e) => update('doctorId', (e.target as HTMLSelectElement).value)}
                    error={errors.doctorId}
                  />
                )}

                {assignedDoctor && (
                  <div className="bg-[var(--sage-100)] rounded-[var(--r-tile)] p-3.5 text-xs space-y-1.5 border border-[var(--sage-200)]">
                    <p className="font-bold text-sm text-[var(--green-900)]">{assignedDoctor.full_name}</p>
                    <p className="text-[var(--text-muted)]">
                      Specialization: <strong className="text-[var(--text-strong)]">{assignedDoctor.specialization || 'Consultant'}</strong>
                    </p>
                    <p className="text-[var(--text-muted)]">
                      Room / Cabin: <strong className="text-[var(--text-strong)]">{assignedDoctor.consultation_room || 'OPD Room'}</strong>
                    </p>
                    <p className="text-[var(--green-800)] font-semibold pt-0.5">
                      Timings: {assignedDoctor.opd_timings || '09:00 AM - 01:00 PM'}
                    </p>
                  </div>
                )}
              </div>

              {submitError && (
                <div
                  role="alert"
                  className="mt-4 p-3 rounded-[var(--r-control)] bg-[var(--danger-bg)] border border-[var(--danger-border)] text-xs text-[var(--danger-text)] flex items-start gap-2"
                >
                  <AlertCircle size={15} className="shrink-0 mt-0.5 text-[var(--danger)]" />
                  <span>{submitError}</span>
                </div>
              )}

              <div className="mt-6 pt-4 border-t border-[var(--line-soft)] flex flex-col gap-2.5">
                <Button
                  type="submit"
                  variant="primary"
                  size="lg"
                  className="w-full min-h-[48px] shadow-sm font-semibold"
                  loading={isSubmitting}
                  disabled={isSubmitting}
                >
                  {isSubmitting ? 'Registering patient...' : 'Register patient'}
                </Button>
                <Link
                  href="/reception"
                  className="w-full min-h-[44px] px-4 text-xs font-semibold rounded-[var(--r-control)] bg-transparent text-[var(--text-muted)] hover:text-[var(--text-strong)] hover:bg-[var(--bg-tile)] transition-all flex items-center justify-center text-center cursor-pointer"
                >
                  Cancel &amp; Return to Reception
                </Link>
              </div>
            </Card>
          </div>
        </div>
      </form>
    </>
  );
}
