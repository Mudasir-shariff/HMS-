import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import {
  authenticateStaffRequest,
  canViewPrescription,
  getPrescriptionById,
  getServerSupabase,
} from '@/lib/prescriptions/server';
import { renderPrescriptionPrintHtml } from '@/lib/prescriptions/pdf-html';
import { resolveClinicBranding } from '@/lib/clinic-branding';
import type { PrescriptionLifecycleStatus } from '@/lib/prescriptions/types';

const IdSchema = z.string().uuid('Invalid prescription ID');

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const staff = await authenticateStaffRequest(request);
  if (!staff) {
    return NextResponse.json({ error: 'Authentication required to download prescriptions.' }, { status: 401 });
  }

  const { id } = await context.params;
  if (!IdSchema.safeParse(id).success) {
    return NextResponse.json({ error: 'Invalid prescription ID.' }, { status: 400 });
  }

  const { prescription } = await getPrescriptionById(id);
  if (!prescription) {
    return NextResponse.json({ error: 'Prescription not found.' }, { status: 404 });
  }

  const status = (prescription.status || 'finalised') as PrescriptionLifecycleStatus;
  if (!canViewPrescription(staff.role, status)) {
    return NextResponse.json({ error: 'Forbidden: Only doctors or admin can view unfinalised drafts.' }, { status: 403 });
  }

  const db = getServerSupabase();
  let hospitalSettings: any = null;
  if (db) {
    const { data } = await db.from('hospital_settings').select('*').limit(1).maybeSingle();
    hospitalSettings = data;
  }

  const paperParam = request.nextUrl.searchParams.get('paper');
  const paperSize: 'A4' | 'A5' | 'thermal' =
    paperParam === 'A5' || paperParam === 'thermal' ? paperParam : 'A4';
  const autoPrint = request.nextUrl.searchParams.get('print') === '1';

  const branding = resolveClinicBranding(hospitalSettings);
  const html = renderPrescriptionPrintHtml(prescription, {
    paperSize,
    hospitalName: branding.hospitalName,
    hospitalSubtitle: branding.subtitle,
    hospitalAddress: branding.address,
    hospitalPhone: branding.phone,
    hospitalEmail: branding.email,
    autoPrint,
  });

  const isDownload = request.nextUrl.searchParams.get('download') === '1';
  const filename = `prescription-${prescription.rx_number || id.slice(0, 8)}.html`;

  return new NextResponse(html, {
    status: 200,
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'no-store',
      ...(isDownload ? { 'Content-Disposition': `attachment; filename="${filename}"` } : {}),
    },
  });
}
