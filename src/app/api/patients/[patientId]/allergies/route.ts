import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import {
  authenticateStaffRequest,
  listPatientAllergies,
  savePatientAllergies,
} from '@/lib/prescriptions/server';

const PatientIdSchema = z.string().uuid('Invalid patient ID');

const SaveAllergiesSchema = z.object({
  status: z.enum(['not_recorded', 'no_known_allergies', 'documented']),
  allergies: z
    .array(
      z.object({
        allergenName: z.string().trim().min(1).max(160),
        reaction: z.preprocess((v) => (v === null ? undefined : v), z.string().trim().max(240).optional()),
        severity: z.enum(['mild', 'moderate', 'severe']).default('moderate'),
      })
    )
    .max(30)
    .default([]),
});

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ patientId: string }> }
) {
  const staff = await authenticateStaffRequest(request);
  if (!staff) {
    return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
  }

  const { patientId } = await context.params;
  if (!PatientIdSchema.safeParse(patientId).success) {
    return NextResponse.json({ error: 'Invalid patient ID.' }, { status: 400 });
  }

  const result = await listPatientAllergies(patientId);
  return NextResponse.json(result);
}

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ patientId: string }> }
) {
  const staff = await authenticateStaffRequest(request);
  if (!staff) {
    return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
  }

  const { patientId } = await context.params;
  if (!PatientIdSchema.safeParse(patientId).success) {
    return NextResponse.json({ error: 'Invalid patient ID.' }, { status: 400 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON payload.' }, { status: 400 });
  }

  const parsed = SaveAllergiesSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues.map((i) => i.message).join(', ') }, { status: 400 });
  }

  const saved = await savePatientAllergies(patientId, parsed.data.status, parsed.data.allergies, staff);
  return NextResponse.json(saved);
}
