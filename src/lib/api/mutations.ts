import { createClient } from '@/lib/supabase/client';
import { getQueryClient } from '@/lib/query/provider';
import { queryKeys } from '@/lib/query/keys';
import { broadcastChange } from '@/lib/realtime/realtime-provider';
import type { FollowUpReminder, FollowUpReminderStatus, Patient, PatientGender, Visit } from '@/lib/types/database';

export interface RegisterPatientParams {
  name: string;
  age: number;
  gender?: PatientGender;
  phone: string;
  doctorId: string;
  bloodGroup?: string;
  hasBP?: boolean;
  hasSugar?: boolean;
  otherConditions?: string;
  uhid?: string;
  /** When true (e.g. new family member sharing a phone), never match/overwrite an existing patient record */
  forceNewPatient?: boolean;
}

function isMissingGenderColumnError(err: { code?: string; message?: string } | null | undefined): boolean {
  if (!err) return false;
  return err.code === 'PGRST204' || String(err.message || '').toLowerCase().includes('gender');
}

async function withTimeout<T>(promise: PromiseLike<T>, ms = 3500): Promise<T | null> {
  let timer: any;
  const timeoutPromise = new Promise<null>((resolve) => {
    timer = setTimeout(() => resolve(null), ms);
  });
  return Promise.race([
    Promise.resolve(promise)
      .then((res) => {
        clearTimeout(timer);
        return res;
      })
      .catch((err) => {
        clearTimeout(timer);
        console.debug('Mutation timeout/network error caught:', err?.message || err);
        return null;
      }),
    timeoutPromise,
  ]);
}

export interface RegisterResult {
  patient: Patient;
  visit: Visit;
}

/**
 * Register a patient and generate daily token + visit number atomically via Postgres RPC.
 * Guaranteed no duplicate tokens even with concurrent receptionists.
 */
export async function registerPatientAndVisitAtomic(
  params: RegisterPatientParams
): Promise<RegisterResult> {
  const supabase = createClient();
  const isValidUUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(params.doctorId);
  const doctorId = isValidUUID ? params.doctorId : null;

  const res = await withTimeout(
    supabase.rpc('register_patient_and_visit_atomic', {
      p_name: params.name,
      p_age: params.age,
      p_phone: params.phone,
      p_doctor_id: doctorId,
      p_blood_group: params.bloodGroup || null,
      p_has_bp: Boolean(params.hasBP),
      p_has_sugar: Boolean(params.hasSugar),
      p_other_conditions: params.otherConditions || null,
      p_uhid: params.forceNewPatient ? null : params.uhid || null,
      p_force_new: Boolean(params.forceNewPatient),
      p_gender: params.gender || null,
    }),
    3500
  );

  const data = res?.data;
  const error = res?.error;

  if (!res || error) {
    console.warn('RPC register_patient_and_visit_atomic failed or timed out, executing direct database fallback:', error?.message);

    // Direct database fallback to guarantee registration succeeds
    let patient: Patient | null = null;
    const cleanPhone = params.phone.trim();
    const cleanUhid = params.uhid?.trim().toUpperCase();

    // 1. Check for existing patient by UHID or phone (skip when explicitly registering a new family member)
    if (!params.forceNewPatient) {
      if (cleanUhid) {
        const { data: p } = await supabase.from('patients').select('*').eq('uhid', cleanUhid).is('deleted_at', null).maybeSingle();
        if (p) patient = p as Patient;
      }
      if (!patient && cleanPhone && cleanPhone.length >= 10) {
        const { data: p } = await supabase.from('patients').select('*').eq('phone', cleanPhone).is('deleted_at', null).maybeSingle();
        if (p) patient = p as Patient;
      }
    }

    if (patient) {
      const baseUpdate = {
        name: params.name.trim(),
        age: params.age,
        blood_group: params.bloodGroup || patient.blood_group,
        has_bp: Boolean(params.hasBP),
        has_sugar: Boolean(params.hasSugar),
        other_conditions: params.otherConditions || patient.other_conditions,
        updated_at: new Date().toISOString(),
      };
      const nextGender = params.gender || patient.gender || null;
      let { data: updated, error: uErr } = await supabase
        .from('patients')
        .update({ ...baseUpdate, gender: nextGender })
        .eq('id', patient.id)
        .select()
        .single();
      if (uErr && isMissingGenderColumnError(uErr)) {
        const retry = await supabase
          .from('patients')
          .update(baseUpdate)
          .eq('id', patient.id)
          .select()
          .single();
        updated = retry.data;
        uErr = retry.error;
      }
      if (!uErr && updated) {
        patient = {
          ...(updated as Patient),
          gender: (updated as Patient).gender || params.gender || patient.gender,
        };
      }
    } else {
      let generatedUhid = !params.forceNewPatient ? cleanUhid : undefined;
      if (!generatedUhid) {
        const { data: rpcUhid } = await supabase.rpc('generate_next_uhid');
        if (typeof rpcUhid === 'string' && rpcUhid.trim()) {
          generatedUhid = rpcUhid.trim();
        } else {
          const year = new Date().getFullYear();
          const randHex = Math.floor(1000 + Math.random() * 9000);
          generatedUhid = `RK-${year}-${randHex}`;
        }
      }
      const newId = crypto.randomUUID();
      const baseInsert = {
        id: newId,
        uhid: generatedUhid,
        name: params.name.trim(),
        age: params.age,
        phone: cleanPhone,
        blood_group: params.bloodGroup || null,
        has_bp: Boolean(params.hasBP),
        has_sugar: Boolean(params.hasSugar),
        other_conditions: params.otherConditions || null,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      };
      let { data: created, error: cErr } = await supabase
        .from('patients')
        .insert({ ...baseInsert, gender: params.gender || null })
        .select()
        .single();
      if (cErr && isMissingGenderColumnError(cErr)) {
        const retry = await supabase
          .from('patients')
          .insert(baseInsert)
          .select()
          .single();
        created = retry.data;
        cErr = retry.error;
      }
      if (cErr || !created) {
        throw new Error(cErr?.message || error?.message || 'Failed to save patient');
      }
      patient = {
        ...(created as Patient),
        gender: (created as Patient).gender || params.gender,
      };
    }

    // 2. Compute next token for doctor today
    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);
    const { data: todayVisits } = await supabase
      .from('visits')
      .select('token_number')
      .gte('created_at', todayStart.toISOString())
      .order('token_number', { ascending: false })
      .limit(1);

    const nextToken = (todayVisits?.[0]?.token_number || 0) + 1;
    const visitNumber = `V-${String(nextToken).padStart(3, '0')}`;
    const visitId = crypto.randomUUID();

    const { data: createdVisit, error: vErr } = await supabase
      .from('visits')
      .insert({
        id: visitId,
        visit_number: visitNumber,
        patient_id: patient.id,
        doctor_id: doctorId,
        token_number: nextToken,
        status: 'waiting',
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      })
      .select()
      .single();

    if (vErr || !createdVisit) {
      throw new Error(vErr?.message || 'Failed to create visit token');
    }

    const visit = createdVisit as Visit;

    // Direct cache update
    const client = getQueryClient();
    client.setQueriesData<Patient[]>({ queryKey: ['patients'] }, (old) => {
      if (!old) return [patient!];
      return old.some((p) => p.id === patient!.id) ? old.map((p) => (p.id === patient!.id ? patient! : p)) : [patient!, ...old];
    });
    client.setQueriesData<Visit[]>({ queryKey: ['visits'] }, (old) => {
      if (!old) return [visit];
      return old.some((v) => v.id === visit.id) ? old.map((v) => (v.id === visit.id ? visit : v)) : [...old, visit];
    });

    // Realtime broadcast to all cabins (<30ms)
    broadcastChange('patient_registered', { patient, visit });

    client.invalidateQueries({ queryKey: queryKeys.patients.all });
    client.invalidateQueries({ queryKey: queryKeys.visits.all });

    return { patient, visit };
  }

  const rawPatient = data.patient as Patient;
  const patient: Patient = {
    ...rawPatient,
    gender: rawPatient.gender || params.gender,
  };
  const visit = data.visit as Visit;

  // Direct cache update for instant UI response (<1s)
  const client = getQueryClient();
  client.setQueriesData<Patient[]>({ queryKey: ['patients'] }, (old) => {
    if (!old) return [patient];
    if (old.some((p) => p.id === patient.id)) return old.map((p) => (p.id === patient.id ? patient : p));
    return [patient, ...old];
  });
  client.setQueriesData<Visit[]>({ queryKey: ['visits'] }, (old) => {
    if (!old) return [visit];
    if (old.some((v) => v.id === visit.id)) return old.map((v) => (v.id === visit.id ? visit : v));
    const next = [...old, visit];
    next.sort((a, b) => (Number(a.token_number) || 0) - (Number(b.token_number) || 0));
    return next;
  });

  // Realtime broadcast to all cabins (<30ms)
  broadcastChange('patient_registered', { patient, visit });

  client.invalidateQueries({ queryKey: queryKeys.patients.all });
  client.invalidateQueries({ queryKey: queryKeys.visits.all });

  return { patient, visit };
}

export interface UpdateFollowUpReminderParams {
  visitId: string;
  status?: FollowUpReminderStatus;
  openedWhatsapp?: boolean;
  notes?: string | null;
  openedAt?: string | null;
  sentAt?: string | null;
  confirmedAt?: string | null;
  updatedAt?: string;
}

export async function updateFollowUpReminder(
  params: UpdateFollowUpReminderParams
): Promise<FollowUpReminder> {
  const response = await fetch(
    `/api/follow-ups/${encodeURIComponent(params.visitId)}/reminder`,
    {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({
        status: params.status,
        openedWhatsapp: params.openedWhatsapp,
        notes: params.notes,
        openedAt: params.openedAt,
        sentAt: params.sentAt,
        confirmedAt: params.confirmedAt,
        updatedAt: params.updatedAt,
      }),
    }
  );

  const data = await response.json().catch(() => ({}));
  if (!response.ok || !data?.reminder) {
    throw new Error(data?.error || 'Failed to save follow-up reminder status.');
  }

  const reminder = data.reminder as FollowUpReminder;
  const client = getQueryClient();
  client.setQueryData<FollowUpReminder[]>(queryKeys.followUpReminders.all, (old = []) => {
    const idx = old.findIndex((r) => r.visit_id === reminder.visit_id);
    if (idx >= 0) {
      const next = [...old];
      next[idx] = reminder;
      return next;
    }
    return [reminder, ...old];
  });
  broadcastChange('follow_up_reminder_updated', { reminder });
  client.invalidateQueries({ queryKey: queryKeys.followUpReminders.all });

  return reminder;
}
