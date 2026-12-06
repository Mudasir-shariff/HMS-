import { NextResponse, type NextRequest } from 'next/server';
import {
  authenticateStaffRequest,
  canCreateOrModifyPrescription,
  canViewPrescription,
  getServerSupabase,
  SavePrescriptionSchema,
  savePrescriptionOnServer,
} from '@/lib/prescriptions/server';
import type { PrescriptionLifecycleStatus, StructuredPrescriptionPayload } from '@/lib/prescriptions/types';

export async function GET(request: NextRequest) {
  const staff = await authenticateStaffRequest(request);
  if (!staff) {
    return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
  }

  if (!canViewPrescription(staff.role, 'finalised')) {
    return NextResponse.json({ error: 'Forbidden.' }, { status: 403 });
  }

  const db = getServerSupabase();
  if (!db) {
    return NextResponse.json({ prescriptions: [] });
  }

  const visitId = request.nextUrl.searchParams.get('visitId');
  const patientId = request.nextUrl.searchParams.get('patientId');

  let query = db
    .from('prescriptions')
    .select('*')
    .is('deleted_at', null)
    .order('created_at', { ascending: false })
    .limit(200);

  if (visitId) query = query.eq('visit_id', visitId);
  if (patientId) query = query.eq('patient_id', patientId);
  if (staff.role === 'receptionist') {
    query = query.in('status', ['finalised', 'amended']);
  }

  const { data: prescriptions, error } = await query;
  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  const rxIds = (prescriptions || []).map((r: any) => r.id);
  let items: any[] = [];
  let labs: any[] = [];
  if (rxIds.length > 0) {
    const [itemsRes, labsRes] = await Promise.all([
      db.from('prescription_items').select('*').in('prescription_id', rxIds).is('deleted_at', null),
      db.from('lab_test_orders').select('*').in('prescription_id', rxIds),
    ]);
    items = itemsRes.data || [];
    labs = labsRes.data || [];
  }

  const hydrated = (prescriptions || []).map((rx: any) => ({
    ...rx,
    items: items.filter((it) => it.prescription_id === rx.id),
    lab_tests: labs.filter((lb) => lb.prescription_id === rx.id),
  }));

  return NextResponse.json({ prescriptions: hydrated });
}

export async function POST(request: NextRequest) {
  const staff = await authenticateStaffRequest(request);
  if (!staff) {
    return NextResponse.json({ error: 'Authentication required to save prescriptions.' }, { status: 401 });
  }

  if (!canCreateOrModifyPrescription(staff.role)) {
    return NextResponse.json(
      { error: 'Only authorised doctors can create, edit, or finalise prescriptions.' },
      { status: 403 }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON request payload.' }, { status: 400 });
  }

  const parsed = SavePrescriptionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues.map((i) => i.message).join(', ') },
      { status: 400 }
    );
  }

  try {
    const result = await savePrescriptionOnServer(
      parsed.data as StructuredPrescriptionPayload,
      staff
    );
    return NextResponse.json(result, { status: 200 });
  } catch (err: any) {
    const msg = err?.message || 'Failed to save prescription.';
    if (msg.startsWith('FORBIDDEN:')) {
      return NextResponse.json({ error: msg.replace('FORBIDDEN:', '').trim() }, { status: 403 });
    }
    if (msg.startsWith('VALIDATION:')) {
      return NextResponse.json({ error: msg.replace('VALIDATION:', '').trim() }, { status: 422 });
    }
    if (msg.startsWith('IMMUTABLE:')) {
      return NextResponse.json({ error: msg.replace('IMMUTABLE:', '').trim() }, { status: 409 });
    }
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
