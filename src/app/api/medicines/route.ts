import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import {
  authenticateStaffRequest,
  canManageMedicineCatalog,
  deleteFormularyMedicine,
  listCustomFormularyMedicines,
  saveFormularyMedicine,
} from '@/lib/prescriptions/server';
import { CLINIC_DOSAGE_FORM_CATEGORIES } from '@/lib/prescriptions/types';

const CreateMedicineSchema = z.object({
  displayName: z.string().trim().min(1, 'Medicine name is required.').max(200),
  dosageForm: z.enum(CLINIC_DOSAGE_FORM_CATEGORIES).default('tablet'),
  genericName: z.preprocess((v) => (v === null ? undefined : v), z.string().trim().max(200).optional()),
  brandName: z.preprocess((v) => (v === null ? undefined : v), z.string().trim().max(200).optional()),
});

export async function GET(request: NextRequest) {
  const staff = await authenticateStaffRequest(request);
  if (!staff) {
    return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
  }

  try {
    const medicines = await listCustomFormularyMedicines();
    return NextResponse.json({ medicines });
  } catch (err: any) {
    return NextResponse.json(
      { error: err?.message || 'Unable to load hospital medicines.' },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  const staff = await authenticateStaffRequest(request);
  if (!staff) {
    return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
  }
  if (!canManageMedicineCatalog(staff.role)) {
    return NextResponse.json(
      { error: 'Only doctors or administrators can add medicines to the database.' },
      { status: 403 }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON payload.' }, { status: 400 });
  }

  const parsed = CreateMedicineSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues.map((i) => i.message).join(', ') },
      { status: 400 }
    );
  }

  try {
    const result = await saveFormularyMedicine(parsed.data, staff);
    return NextResponse.json(result, { status: result.alreadyExisted ? 200 : 201 });
  } catch (err: any) {
    const msg = err?.message || 'Unable to save medicine to database.';
    const status = msg.startsWith('FORBIDDEN') ? 403 : 500;
    return NextResponse.json({ error: msg }, { status });
  }
}

export async function DELETE(request: NextRequest) {
  const staff = await authenticateStaffRequest(request);
  if (!staff) {
    return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
  }
  if (!canManageMedicineCatalog(staff.role)) {
    return NextResponse.json(
      { error: 'Only doctors or administrators can delete saved medicines.' },
      { status: 403 }
    );
  }

  const id = request.nextUrl.searchParams.get('id');
  if (!id || !z.string().uuid().safeParse(id).success) {
    return NextResponse.json({ error: 'Valid medicine id is required.' }, { status: 400 });
  }

  try {
    await deleteFormularyMedicine(id, staff);
    return NextResponse.json({ deleted: true });
  } catch (err: any) {
    return NextResponse.json(
      { error: err?.message || 'Unable to delete medicine.' },
      { status: 500 }
    );
  }
}
