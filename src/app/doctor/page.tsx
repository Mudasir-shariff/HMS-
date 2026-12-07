'use client';

import { useEffect, useMemo, useState } from 'react';
import { Calendar, ChevronRight, Stethoscope, FileText, AlertTriangle, RefreshCw } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Card, CardHeader, Button, StatusPill, Avatar, EmptyState, SearchInput, useToast } from '@/components/ui';
import { useAuth } from '@/lib/auth/context';
import { SINGLE_LOGIN_IDS } from '@/lib/auth/roles';
import { useVisits, usePatients, useDoctors, usePrescriptions } from '@/lib/query/hooks';
import { queryKeys } from '@/lib/query/keys';
import { useQueryClient } from '@tanstack/react-query';
import { createClient } from '@/lib/supabase/client';
import { registerPatientAndVisitAtomic } from '@/lib/api/mutations';
import { broadcastChange } from '@/lib/realtime/realtime-provider';
import { formatClinicAutoDate, isTodayOrWithin24Hours } from '@/lib/utils/date';
import { validateQuickPatientInput } from '@/lib/utils/validation';
import { QuickPatientFields } from '@/components/doctor/QuickPatientFields';
import type { PatientGender, Visit } from '@/lib/types/database';
import { clsx } from 'clsx';

type Tab = 'queue' | 'completed';

export default function DoctorPage() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const toast = useToast();
  const { user } = useAuth();
  const {
    data: visits = [],
    isLoading: visitsLoading,
    isError: visitsError,
    error: visitsErrObj,
    refetch: refetchVisits,
  } = useVisits({ onlyToday: true }); // Doctor queue: today's visits only
  const { data: patients = [] } = usePatients();
  const { data: doctors = [] } = useDoctors();
  const { data: prescriptions = [] } = usePrescriptions();
  const [tab, setTab] = useState<Tab>('queue');
  const [search, setSearch] = useState('');

  // Quick Doctor Registration (Name, Age, Sex + Auto Date — no mobile or token needed)
  const [quickName, setQuickName] = useState('');
  const [quickAge, setQuickAge] = useState('');
  const [quickGender, setQuickGender] = useState<PatientGender | ''>('');
  const [quickErrors, setQuickErrors] = useState<Record<string, string>>({});
  const [isRegistering, setIsRegistering] = useState(false);
  const [autoDateLabel, setAutoDateLabel] = useState('');

  useEffect(() => {
    setAutoDateLabel(formatClinicAutoDate());
  }, []);

  const canonicalDoctor = doctors[0];
  const rawDocName = canonicalDoctor?.user?.full_name || canonicalDoctor?.full_name || user?.fullName;
  const currentDoctor = {
    full_name:
      !rawDocName || rawDocName === 'Doctor RK' || rawDocName === 'Dr. Pruthveesh .R'
        ? 'Dr. Pruthvesh R.'
        : rawDocName,
    specialization: canonicalDoctor?.specialization || user?.specialization || 'Trauma & Joint Replacement Surgeon',
    consultation_room: canonicalDoctor?.consultation_room || user?.consultationRoom || 'OPD Room 1',
  };

  // Memoized O(1) patient map and single-pass visit enrichment
  const { waitingQueue, completedQueue } = useMemo(() => {
    // 1. Precompute patient visit counts in O(V)
    const patientVisitCountMap = new Map<string, number>();
    visits.forEach((v) => {
      patientVisitCountMap.set(v.patient_id, (patientVisitCountMap.get(v.patient_id) || 0) + 1);
    });

    // 2. Precompute patient lookup map in O(P)
    const patientMap = new Map<string, (typeof patients)[0]>();
    patients.forEach((p) => patientMap.set(p.id, p));

    // 3. Precompute prescribed visit IDs to guarantee zero ghost patients in waiting queue
    const prescribedVisitIds = new Set(prescriptions.map((rx) => rx.visit_id).filter(Boolean));

    // 4. Single-doctor hospital mode: all OPD visits route to Dr. Pruthvesh R.
    const doctorVisits = visits;

    const waiting: any[] = [];
    const completed: any[] = [];

    doctorVisits.forEach((v) => {
      const patient = patientMap.get(v.patient_id);
      const totalVisits = patientVisitCountMap.get(v.patient_id) || 1;
      const pastCount = Math.max(0, totalVisits - 1);
      const enriched = {
        ...v,
        patientName: patient?.name || 'Patient',
        patientAge: patient?.age || 0,
        patientGender: patient?.gender,
        patientUhid: patient?.uhid || '—',
        patientPhone: patient?.phone || '—',
        hasBP: patient?.has_bp || false,
        hasSugar: patient?.has_sugar || false,
        otherConditions: patient?.other_conditions || '',
        pastVisits: pastCount,
      };

      const isAlreadyPrescribed =
        v.status === 'completed' ||
        v.status === 'prescribed' ||
        v.status === 'dispensed' ||
        prescribedVisitIds.has(v.id);

      if (isAlreadyPrescribed) {
        // Only show today's consulted patients (disappears after 24 hours)
        if (isTodayOrWithin24Hours(v.updated_at || v.created_at)) {
          completed.push({
            ...enriched,
            status: 'completed',
          });
        }
      } else if (v.status === 'waiting' || v.status === 'in_consultation') {
        // Doctor queue: show today's / active patients (within 24 hours)
        if (isTodayOrWithin24Hours(v.created_at)) {
          waiting.push(enriched);
        }
      }
    });

    waiting.sort((a, b) => a.token_number - b.token_number);
    completed.sort((a, b) => a.token_number - b.token_number);

    return { waitingQueue: waiting, completedQueue: completed };
  }, [visits, patients, prescriptions]);

  // When doctor calls a new patient, auto-complete any previous in_consultation visit
  const handleStartConsultation = async (targetVisit: any) => {
    const resolvedDocId = SINGLE_LOGIN_IDS.DOCTOR;
    const prevInConsultation = visits.filter(
      (v) => v.id !== targetVisit.id && v.status === 'in_consultation'
    );

    if (prevInConsultation.length > 0) {
      queryClient.setQueriesData<Visit[]>({ queryKey: queryKeys.visits.all }, (old) =>
        old ? old.map((v) => (prevInConsultation.some((p) => p.id === v.id) ? { ...v, status: 'completed' } : v)) : []
      );
      for (const prev of prevInConsultation) {
        broadcastChange('visit_updated', { visit: { id: prev.id, status: 'completed' } });
      }
      try {
        const supabase = createClient();
        for (const prev of prevInConsultation) {
          supabase
            .from('visits')
            .update({ status: 'completed', updated_at: new Date().toISOString() })
            .eq('id', prev.id)
            .then(() => {});
        }
      } catch (err) {
        console.warn('Auto-completing previous visit warning:', err);
      }
    }

    broadcastChange('visit_updated', { visit: { id: targetVisit.id, status: 'in_consultation' } });

    router.push(
      `/doctor/prescribe?visitId=${targetVisit.id}&patientId=${targetVisit.patient_id}&name=${encodeURIComponent(
        targetVisit.patientName
      )}&uhid=${targetVisit.patientUhid}&age=${targetVisit.patientAge}&gender=${encodeURIComponent(
        targetVisit.patientGender || ''
      )}&doctorId=${resolvedDocId}`
    );
  };

  const handleDoctorQuickRegister = async () => {
    const check = validateQuickPatientInput(quickName, quickAge, quickGender);
    if (!check.valid) {
      setQuickErrors(check.errors);
      toast.error(check.firstMessage);
      return;
    }

    setQuickErrors({});
    setIsRegistering(true);
    try {
      const resolvedDocId = canonicalDoctor?.id || user?.doctorId || SINGLE_LOGIN_IDS.DOCTOR;
      const { patient, visit } = await registerPatientAndVisitAtomic({
        name: check.name,
        age: check.age,
        gender: check.gender,
        phone: '',
        doctorId: resolvedDocId,
        forceNewPatient: true,
      });

      toast.success(`Registered ${patient.name} (${patient.uhid})`);
      setQuickName('');
      setQuickAge('');
      setQuickGender('');

      router.push(
        `/doctor/prescribe?visitId=${visit.id}&patientId=${patient.id}&name=${encodeURIComponent(
          patient.name
        )}&uhid=${encodeURIComponent(patient.uhid)}&age=${patient.age}&gender=${encodeURIComponent(
          patient.gender || check.gender
        )}&doctorId=${resolvedDocId}`
      );
    } catch (err: any) {
      toast.error(err?.message || 'Unable to register patient right now.');
    } finally {
      setIsRegistering(false);
    }
  };

  const activeList = tab === 'queue' ? waitingQueue : completedQueue;
  const filteredActiveList = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return activeList;
    return activeList.filter(
      (item) =>
        item.patientName.toLowerCase().includes(q) ||
        item.patientUhid.toLowerCase().includes(q) ||
        item.visit_number.toLowerCase().includes(q)
    );
  }, [activeList, search]);

  return (
    <>
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4 sm:mb-5">
        <div>
          <h1 className="text-xl sm:text-2xl lg:text-3xl font-bold font-[family-name:var(--font-heading)] text-[var(--text-strong)] tracking-tight">
            Doctor Consultation Portal
          </h1>
          <p className="text-xs sm:text-sm text-[var(--text-muted)] mt-1 flex items-center gap-1.5 flex-wrap">
            <span className="font-semibold text-[var(--green-700)]">{currentDoctor.full_name}</span>
            <span>·</span>
            <span>{currentDoctor.specialization}</span>
            <span>·</span>
            <span>{currentDoctor.consultation_room}</span>
          </p>
        </div>

        {autoDateLabel && (
          <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[var(--r-pill)] bg-white border border-[var(--line-soft)] text-xs font-semibold text-[var(--text-strong)] shrink-0 self-start sm:self-auto shadow-2xs">
            <Calendar size={14} className="text-[var(--green-700)]" />
            <span>{autoDateLabel}</span>
          </div>
        )}
      </div>

      {/* Quick Patient Registration directly from Doctor Portal */}
      <Card className="mb-5 !p-3.5 sm:!p-4 border-[var(--green-600)]/25 bg-[var(--bg-card)]">
        <div className="flex items-center justify-between gap-2 mb-2.5">
          <div>
            <h2 className="text-sm font-bold text-[var(--text-strong)]">
              New Patient Registration &amp; Quick Rx
            </h2>
            <p className="text-[11px] text-[var(--text-muted)]">
              Enter patient Name, Age &amp; Sex to register immediately and open prescription.
            </p>
          </div>
        </div>
        <QuickPatientFields
          name={quickName}
          age={quickAge}
          gender={quickGender}
          autoDateLabel={autoDateLabel}
          errors={quickErrors}
          submitting={isRegistering}
          onNameChange={(val) => {
            setQuickName(val);
            if (quickErrors.name) setQuickErrors((prev) => ({ ...prev, name: '' }));
          }}
          onAgeChange={(val) => {
            setQuickAge(val);
            if (quickErrors.age) setQuickErrors((prev) => ({ ...prev, age: '' }));
          }}
          onGenderChange={(g) => {
            setQuickGender(g);
            if (quickErrors.gender) setQuickErrors((prev) => ({ ...prev, gender: '' }));
          }}
          onSubmit={handleDoctorQuickRegister}
          submitLabel="Register & Start Rx"
        />
      </Card>

      {/* Pill Tab Switcher */}
      <div className="flex gap-1.5 bg-white rounded-[var(--r-pill)] p-1.5 w-full sm:w-fit shadow-[var(--shadow-float)] mb-5 overflow-x-auto no-scrollbar snap-x border border-[var(--line-soft)]">
        {[
          { id: 'queue' as Tab, label: 'Waiting in Queue', count: waitingQueue.length },
          { id: 'completed' as Tab, label: "Today's Consulted", count: completedQueue.length },
        ].map((t) => (
          <button
            key={t.id}
            onClick={() => setTab(t.id)}
            className={clsx(
              'flex items-center gap-2 px-3.5 sm:px-4 py-2 rounded-[var(--r-pill)] text-xs sm:text-sm font-semibold transition-all duration-150 shrink-0 min-h-[40px] snap-start touch-manipulation cursor-pointer',
              tab === t.id
                ? 'bg-[var(--green-600)] text-white shadow-xs'
                : 'text-[var(--text-body)] hover:bg-[var(--bg-tile)]'
            )}
          >
            {t.label}
            <span
              className={clsx(
                'inline-flex items-center justify-center h-5 min-w-[20px] px-1.5 rounded-full text-xs font-bold tabular-nums',
                tab === t.id ? 'bg-white/20 text-white' : 'bg-[var(--bg-tile)] text-[var(--text-muted)]'
              )}
            >
              {t.count}
            </span>
          </button>
        ))}
      </div>

      {/* Queue Card */}
      <Card>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
          <CardHeader
            title={tab === 'queue' ? 'Patients Waiting for You' : 'Completed Consultations'}
            count={filteredActiveList.length}
          />
          <SearchInput
            value={search}
            onChange={setSearch}
            onClear={() => setSearch('')}
            placeholder="Search patient name or UHID..."
            className="w-full sm:w-72"
            clearLabel="Clear queue search"
          />
        </div>

        {visitsError && visits.length === 0 ? (
          <div
            role="alert"
            className="rounded-[var(--r-tile)] border border-[var(--danger-border)] bg-[var(--danger-bg)] p-6 text-center space-y-3"
          >
            <div className="h-11 w-11 rounded-full bg-white text-[var(--danger)] flex items-center justify-center mx-auto border border-[var(--danger-border)]">
              <AlertTriangle size={20} />
            </div>
            <div>
              <p className="text-sm font-bold text-[var(--danger-text)]">Queue could not load</p>
              <p className="text-xs text-[var(--danger-text)]/80 mt-1">
                {visitsErrObj instanceof Error ? visitsErrObj.message : 'Unable to fetch the doctor queue right now.'}
              </p>
            </div>
            <Button
              size="sm"
              variant="secondary"
              icon={<RefreshCw size={14} />}
              onClick={() => refetchVisits()}
              className="mx-auto"
            >
              Retry Loading Queue
            </Button>
          </div>
        ) : visitsLoading && visits.length === 0 ? (
          <div className="py-10 text-center text-xs text-[var(--text-muted)]">
            Loading live consultation queue...
          </div>
        ) : search.trim() && filteredActiveList.length === 0 ? (
          <EmptyState
            icon={<Stethoscope size={24} />}
            title="No matching patients"
            description={`No ${tab === 'queue' ? 'waiting' : 'completed'} patients matched "${search}".`}
            action={
              <Button size="sm" variant="secondary" onClick={() => setSearch('')}>
                Clear Search
              </Button>
            }
          />
        ) : activeList.length === 0 ? (
          <EmptyState
            icon={<Stethoscope size={24} />}
            title={tab === 'queue' ? 'No patients in the queue' : 'No consultations completed today'}
            description={
              tab === 'queue'
                ? 'Register a new patient above or open patients registered from reception here.'
                : 'Completed consultations and prescribed records from today will appear here.'
            }
            action={
              <Button
                size="sm"
                variant="secondary"
                icon={<RefreshCw size={14} />}
                onClick={() => refetchVisits()}
              >
                Refresh Queue
              </Button>
            }
          />
        ) : (
          <div className="flex flex-col gap-2.5">
            {filteredActiveList.map((p) => {
              const timeStr = new Date(p.created_at).toLocaleTimeString('en-IN', {
                hour: '2-digit',
                minute: '2-digit',
              });

              return (
                <div
                  key={p.id}
                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white rounded-[var(--r-tile)] p-3.5 sm:p-4 border border-[var(--line-soft)] hover:border-[var(--green-600)]/50 hover:shadow-subtle transition-all"
                >
                  {/* Left: Avatar + Patient Info + Auto Date/Time */}
                  <div className="flex items-start sm:items-center gap-3 min-w-0">
                    <Avatar name={p.patientName} size="md" className="shrink-0" />

                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-base font-bold text-[var(--text-strong)] leading-tight">{p.patientName}</span>
                        <span className="text-xs text-[var(--text-muted)] font-medium tabular-nums">
                          {p.patientAge}y{p.patientGender ? ` · ${p.patientGender}` : ''}
                        </span>
                        {p.hasBP && <StatusPill variant="warning" label="BP" />}
                        {p.hasSugar && <StatusPill variant="info" label="Sugar" />}
                      </div>

                      <div className="flex items-center gap-x-2 gap-y-0.5 mt-1 text-xs text-[var(--text-muted)] flex-wrap">
                        <span className="font-mono font-semibold text-[var(--text-strong)]">{p.patientUhid}</span>
                        <span>·</span>
                        <span>{formatClinicAutoDate(p.created_at) || autoDateLabel} · {timeStr}</span>
                        {p.pastVisits > 0 && (
                          <>
                            <span>·</span>
                            <span className="text-[var(--green-700)] font-bold">
                              {p.pastVisits} past visit{p.pastVisits !== 1 ? 's' : ''}
                            </span>
                          </>
                        )}
                        {p.otherConditions && (
                          <>
                            <span>·</span>
                            <span className="italic truncate max-w-xs">{p.otherConditions}</span>
                          </>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Action */}
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between sm:justify-end gap-2.5 w-full sm:w-auto pt-2.5 sm:pt-0 border-t sm:border-t-0 border-[var(--line-soft)]">
                    {tab === 'queue' ? (
                      <>
                        <div className="flex items-center justify-between sm:justify-start gap-2">
                          {p.status === 'in_consultation' ? (
                            <span className="text-xs bg-[#F0F9FF] text-[#075985] font-bold px-3 py-1 rounded-full border border-[#BAE6FD]">
                              ● In Consultation
                            </span>
                          ) : (
                            <span className="text-xs bg-[#FFFBEB] text-[#92400E] font-semibold px-2.5 py-1 rounded-full border border-[#FDE68A]">
                              Waiting in Lobby
                            </span>
                          )}
                        </div>
                        <Button
                          size="sm"
                          onClick={() => handleStartConsultation(p)}
                          className={`w-full sm:w-auto justify-center min-h-[44px] sm:min-h-[38px] font-semibold shadow-xs ${p.status === 'in_consultation' ? 'bg-[var(--green-900)] text-white' : ''}`}
                          icon={<ChevronRight size={14} />}
                          iconPosition="right"
                        >
                          {p.status === 'in_consultation' ? 'Resume Consultation' : 'Start Consultation'}
                        </Button>
                      </>
                    ) : (
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between sm:justify-end gap-2.5 w-full sm:w-auto">
                        <div className="flex items-center justify-between sm:justify-start gap-2">
                          <span className="text-xs bg-[#ECFDF5] text-[#065F46] font-bold px-3 py-1 rounded-full border border-[#A7F3D0]">
                            Completed
                          </span>
                        </div>
                        <Link
                          href={`/doctor/prescribe?visitId=${p.id}&patientId=${p.patient_id}&name=${encodeURIComponent(
                            p.patientName
                          )}&uhid=${p.patientUhid}&age=${p.patientAge}&gender=${encodeURIComponent(
                            p.patientGender || ''
                          )}&doctorId=${p.doctor_id || SINGLE_LOGIN_IDS.DOCTOR}`}
                          className="w-full sm:w-auto"
                        >
                          <Button size="sm" variant="secondary" className="w-full sm:w-auto justify-center min-h-[44px] sm:min-h-[38px] font-semibold" icon={<FileText size={13} />}>
                            View Rx
                          </Button>
                        </Link>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </Card>
    </>
  );
}
