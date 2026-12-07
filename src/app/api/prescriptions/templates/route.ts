import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import {
  authenticateStaffRequest,
  canCreateOrModifyPrescription,
  deleteDoctorTemplate,
  listDoctorTemplates,
  MedicationItemSchema,
  saveDoctorTemplate,
} from '@/lib/prescriptions/server';

const optStr = (max: number) =>
  z.preprocess((v) => (v === null ? undefined : v), z.string().trim().max(max).optional());

const CreateTemplateSchema = z.object({
  name: z.string().trim().min(1).max(120),
  template_type: z.enum(['prescription', 'advice', 'restriction']).default('prescription'),
  diagnosis: optStr(500),
  diagnosis_type: z.preprocess(
    (v) => (v === null ? undefined : v),
    z.enum(['provisional', 'confirmed']).optional()
  ),
  advice: optStr(2000),
  activity_restrictions: optStr(1500),
  items_snapshot: z.array(MedicationItemSchema).default([]),
  lab_tests: z.array(z.string().max(200)).default([]),
  is_shared: z.boolean().default(false),
});

export async function GET(request: NextRequest) {
  const staff = await authenticateStaffRequest(request);
  if (!staff) {
    return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
  }
  const templates = await listDoctorTemplates(staff.userId);
  return NextResponse.json({ templates });
}

export async function POST(request: NextRequest) {
  const staff = await authenticateStaffRequest(request);
  if (!staff) {
    return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
  }
  if (!canCreateOrModifyPrescription(staff.role)) {
    return NextResponse.json({ error: 'Only authorised doctors can save templates.' }, { status: 403 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON payload.' }, { status: 400 });
  }

  const parsed = CreateTemplateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues.map((i) => i.message).join(', ') }, { status: 400 });
  }

  try {
    const template = await saveDoctorTemplate(parsed.data as any, staff);
    return NextResponse.json({ template }, { status: 201 });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || 'Unable to save template.' }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest) {
  const staff = await authenticateStaffRequest(request);
  if (!staff) {
    return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
  }
  if (!canCreateOrModifyPrescription(staff.role)) {
    return NextResponse.json({ error: 'Only authorised doctors can delete templates.' }, { status: 403 });
  }

  const id = request.nextUrl.searchParams.get('id');
  if (!id || !z.string().uuid().safeParse(id).success) {
    return NextResponse.json({ error: 'Valid template id is required.' }, { status: 400 });
  }

  await deleteDoctorTemplate(id, staff);
  return NextResponse.json({ deleted: true });
}
