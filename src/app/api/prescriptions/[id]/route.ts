import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import {
  authenticateStaffRequest,
  cancelFinalisedPrescription,
  canCreateOrModifyPrescription,
  canViewPrescription,
  getPrescriptionById,
  LifecycleActionSchema,
  savePrescriptionOnServer,
} from '@/lib/prescriptions/server';
import type { PrescriptionLifecycleStatus, StructuredPrescriptionPayload } from '@/lib/prescriptions/types';

const IdSchema = z.string().uuid('Invalid prescription ID');

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const staff = await authenticateStaffRequest(request);
  if (!staff) {
    return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
  }

  const { id } = await context.params;
  if (!IdSchema.safeParse(id).success) {
    return NextResponse.json({ error: 'Invalid prescription ID.' }, { status: 400 });
  }

  const { prescription, revisions } = await getPrescriptionById(id);
  if (!prescription) {
    return NextResponse.json({ error: 'Prescription not found.' }, { status: 404 });
  }

  const status = (prescription.status || 'finalised') as PrescriptionLifecycleStatus;
  if (!canViewPrescription(staff.role, status)) {
    return NextResponse.json({ error: 'Forbidden.' }, { status: 403 });
  }

  return NextResponse.json({ prescription, revisions });
}

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const staff = await authenticateStaffRequest(request);
  if (!staff) {
    return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
  }

  if (!canCreateOrModifyPrescription(staff.role)) {
    return NextResponse.json(
      { error: 'Only authorised doctors can modify or cancel prescriptions.' },
      { status: 403 }
    );
  }

  const { id } = await context.params;
  if (!IdSchema.safeParse(id).success) {
    return NextResponse.json({ error: 'Invalid prescription ID.' }, { status: 400 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON request payload.' }, { status: 400 });
  }

  const parsed = LifecycleActionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues.map((i) => i.message).join(', ') },
      { status: 400 }
    );
  }

  try {
    const { action, reason, payload } = parsed.data;
    if (action === 'cancel') {
      const updated = await cancelFinalisedPrescription(id, reason || '', staff);
      return NextResponse.json({ prescription: updated });
    }

    if (!payload) {
      return NextResponse.json(
        { error: 'Prescription payload is required for review, finalise, or amend actions.' },
        { status: 400 }
      );
    }

    const nextStatus: PrescriptionLifecycleStatus =
      action === 'review' ? 'reviewed' : action === 'amend' ? 'amended' : 'finalised';

    const result = await savePrescriptionOnServer(
      {
        ...(payload as StructuredPrescriptionPayload),
        id,
        status: nextStatus,
        amendmentReason: action === 'amend' ? reason || payload.amendmentReason : payload.amendmentReason,
      },
      staff
    );

    return NextResponse.json(result);
  } catch (err: any) {
    const msg = err?.message || 'Unable to update prescription.';
    if (msg.startsWith('FORBIDDEN:')) return NextResponse.json({ error: msg.replace('FORBIDDEN:', '').trim() }, { status: 403 });
    if (msg.startsWith('VALIDATION:')) return NextResponse.json({ error: msg.replace('VALIDATION:', '').trim() }, { status: 422 });
    if (msg.startsWith('IMMUTABLE:')) return NextResponse.json({ error: msg.replace('IMMUTABLE:', '').trim() }, { status: 409 });
    if (msg.startsWith('NOT_FOUND:')) return NextResponse.json({ error: msg.replace('NOT_FOUND:', '').trim() }, { status: 404 });
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
