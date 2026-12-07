import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import {
  authenticateStaffRequest,
  canViewPrescription,
  getPrescriptionById,
  getServerSupabase,
} from '@/lib/prescriptions/server';
import { renderPrescriptionPrintHtml } from '@/lib/prescriptions/pdf-html';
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
  let tokenNumber: number | undefined;
  if (db) {
    const { data } = await db.from('hospital_settings').select('*').limit(1).maybeSingle();
    hospitalSettings = data;
    if (prescription.visit_id) {
      const { data: visitRow } = await db
        .from('visits')
        .select('token_number')
        .eq('id', prescription.visit_id)
        .maybeSingle();
      if (visitRow?.token_number) {
        tokenNumber = visitRow.token_number;
      }
    }
  }

  const paperParam = request.nextUrl.searchParams.get('paper');
  const paperSize: 'A4' | 'A5' | 'thermal' =
    paperParam === 'A5' || paperParam === 'thermal' ? paperParam : 'A4';
  const autoPrint = request.nextUrl.searchParams.get('print') === '1';

  const html = renderPrescriptionPrintHtml(prescription, {
    paperSize,
    hospitalName: hospitalSettings?.hospital_name || 'RADHAKRISHNA HOSPITAL',
    hospitalSubtitle: hospitalSettings?.prescription_header || 'MULTISPECIALITY CARE',
    hospitalAddress:
      hospitalSettings?.address ||
      'Ward No. 10, Near Rama Mandir Road, NR Extension, Chintamani, Karnataka',
    hospitalPhone: hospitalSettings?.phone || '',
    tokenNumber,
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
