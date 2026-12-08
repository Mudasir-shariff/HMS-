import {
  convertDbItemToStructured,
  formatAllergySummary,
  formatStructuredMedicationRow,
} from './formatting';
import { CLINIC_BRANDING, resolveClinicBranding } from '../clinic-branding';
import { HOSPITAL_LOGO_DATA_URI } from '../hospital-logo-data';
import { LOCATION_QR_DATA_URI } from '../location-qr-data';
import { formatClinicDateTime } from '../utils/date';
import type {
  AllergyStatus,
  PatientAllergyRecord,
  StructuredMedicationItem,
  VitalsData,
} from './types';
import type { Prescription } from '../types/database';

function esc(value?: string | number | null): string {
  if (value === undefined || value === null) return '';
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export interface PdfRenderOptions {
  paperSize?: 'A4' | 'A5' | 'thermal';
  hospitalName?: string;
  hospitalSubtitle?: string;
  hospitalAddress?: string;
  hospitalPhone?: string;
  hospitalEmail?: string;
  tokenNumber?: string | number;
  autoPrint?: boolean;
}

export function renderPrescriptionPrintHtml(
  rx: Prescription,
  options: PdfRenderOptions = {}
): string {
  const branding = resolveClinicBranding({
    hospital_name: options.hospitalName,
    prescription_header: options.hospitalSubtitle,
    address: options.hospitalAddress,
    phone: options.hospitalPhone,
    email: options.hospitalEmail,
  });
  const paper = options.paperSize || 'A4';
  const docSnap: any = rx.doctor_snapshot || {};
  const patSnap: any = rx.patient_snapshot || {};
  const items: StructuredMedicationItem[] = Array.isArray(rx.items)
    ? rx.items.map((it: any) => (it.dosageForm ? it : convertDbItemToStructured(it)))
    : [];

  const rows = items.map(formatStructuredMedicationRow);
  const showDoseColumn = items.some((it) => Boolean(it.prescribedDose?.trim()));
  const vitals = (rx.vitals || {}) as VitalsData;
  const vitalParts = [
    vitals.bp ? `BP: ${esc(vitals.bp)}` : '',
    vitals.pulse ? `Pulse: ${esc(vitals.pulse)}` : '',
    vitals.temperature ? `Temp: ${esc(vitals.temperature)}` : '',
    vitals.spo2 ? `SpO2: ${esc(vitals.spo2)}` : '',
    vitals.weight ? `Wt: ${esc(vitals.weight)}` : '',
    vitals.rbs ? `RBS: ${esc(vitals.rbs)}` : '',
  ].filter(Boolean);

  const allergyStatus = (rx.allergy_status || 'not_recorded') as AllergyStatus;
  const allergies = Array.isArray(rx.allergy_snapshot)
    ? (rx.allergy_snapshot as unknown as PatientAllergyRecord[])
    : [];
  const allergyText = formatAllergySummary(allergyStatus, allergies);

  const rawNotes = rx.notes || '';
  const hasAvoidStamp = rawNotes.includes('AVOID: 1. LIFTING');
  const hasNoMassageStamp = rawNotes.includes('NO MASSAGE');
  const hasAllergyStamp = rawNotes.includes('IF ALLERGY:');
  const activeStampCount = (hasAvoidStamp ? 1 : 0) + (hasNoMassageStamp ? 1 : 0) + (hasAllergyStamp ? 1 : 0);

  const cleanAdviceLines = rawNotes
    .split(/\r?\n/)
    .map((s) => s.trim())
    .filter(
      (line) =>
        Boolean(line) &&
        !line.startsWith('AVOID: 1. LIFTING') &&
        !line.startsWith('RESTRICTIONS: NO MASSAGE') &&
        !line.startsWith('IF ALLERGY: STOP MEDICINES')
    );

  const restrictionLines = (rx.activity_restrictions || '')
    .split(/\r?\n/)
    .map((s) => s.trim())
    .filter(Boolean);

  const labTests = Array.isArray(rx.lab_tests) ? rx.lab_tests.map((l) => l.test_name).filter(Boolean) : [];
  const { dateStr, timeStr } = formatClinicDateTime(rx.finalised_at || rx.created_at);

  let followUpDisplay = '';
  if (rx.follow_up_date) {
    const fDate = new Date(rx.follow_up_date);
    if (!Number.isNaN(fDate.getTime())) {
      followUpDisplay = fDate.toLocaleDateString('en-IN', {
        day: '2-digit',
        month: 'long',
        year: 'numeric',
        timeZone: 'Asia/Kolkata',
      });
    }
  }

  const pageCss =
    paper === 'thermal'
      ? '@page { size: 80mm auto; margin: 2mm; } body { max-width: 74mm; margin: 0 auto; font-size: 9pt; } .rx-shell { display: block; padding: 3mm; box-sizing: border-box; }'
      : paper === 'A5'
      ? '@page { size: A5 portrait; margin: 4mm; } body { max-width: 148mm; margin: 0 auto; font-size: 9pt; } .rx-shell { box-sizing: border-box; min-height: 194mm; padding: 4mm 5mm; display: flex; flex-direction: column; justify-content: space-between; }'
      : '@page { size: A4 portrait; margin: 5mm; } body { max-width: 210mm; margin: 0 auto; font-size: 10pt; } .rx-shell { box-sizing: border-box; min-height: 277mm; padding: 5mm 6mm; display: flex; flex-direction: column; justify-content: space-between; }';

  const statusBadge =
    rx.status === 'cancelled'
      ? '<span class="badge badge-danger">CANCELLED</span>'
      : rx.status === 'amended'
      ? '<span class="badge badge-warn">AMENDED</span>'
      : rx.status === 'draft'
      ? '<span class="badge badge-muted">DRAFT (NOT FINALISED)</span>'
      : '';

  const rowsHtml =
    rows.length > 0
      ? rows
          .map(
            (r, idx) => `
      <tr class="med-row">
        <td>
          <div class="med-name">${idx + 1}. ${esc(r.medicineAndStrength)}</div>
          ${r.secondaryMeta ? `<div class="med-meta">${esc(r.secondaryMeta)}</div>` : ''}
        </td>
        ${showDoseColumn ? `<td>${esc(r.prescribedDose)}</td>` : ''}
        <td>${esc(r.frequencyAndTiming)}</td>
        <td>${esc(r.routeAndInstructions)}</td>
        <td class="right">${esc(r.duration)}</td>
      </tr>`
          )
          .join('')
      : '';

  const stampGridHtml =
    activeStampCount > 0
      ? `<div class="stamp-grid" style="grid-template-columns: repeat(${Math.min(activeStampCount, 3)}, minmax(0, 1fr));">
          ${hasAvoidStamp ? '<div class="stamp-box"><div class="stamp-title">AVOID</div><div class="stamp-text">1. LIFTING · 2. BENDING · 3. ROAD TRAVEL · 4. PROLONGED SITTINGS</div></div>' : ''}
          ${hasNoMassageStamp ? '<div class="stamp-box"><div class="stamp-text" style="padding-top:4px;">&#9758; NO MASSAGE · &#9758; NO OINTMENT · &#9758; NO HOT WATER</div></div>' : ''}
          ${hasAllergyStamp ? '<div class="stamp-box stamp-alert"><div class="stamp-title">IF ALLERGY</div><div class="stamp-text">STOP MEDICINES · SEEK MEDICAL ATTENTION · STAT TAB AVIL</div></div>' : ''}
        </div>`
      : '';

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>Prescription ${esc(rx.rx_number || rx.id)}</title>
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=Roboto:wght@700&display=swap" rel="stylesheet" />
  <style>
    ${pageCss}
    * { box-sizing: border-box; }
    body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; color: #0f172a; line-height: 1.4; padding: 8px; margin: 0 auto; background: #ffffff; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
    .header { display: flex; justify-content: space-between; align-items: flex-start; gap: 16px; border-bottom: 2px solid #0f5132; padding-bottom: 10px; }
    .header-brand { display: flex; align-items: flex-start; gap: ${paper === 'thermal' ? '8px' : '12px'}; min-width: 0; }
    .hospital-logo { width: ${paper === 'thermal' ? '34px' : paper === 'A5' ? '50px' : '58px'}; height: ${paper === 'thermal' ? '34px' : paper === 'A5' ? '50px' : '58px'}; object-fit: contain; border: none !important; outline: none !important; box-shadow: none !important; background: transparent !important; padding: 0; margin: 0; flex-shrink: 0; display: block; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
    .clinic-name { font-size: 18px; font-weight: 800; color: #0f5132; margin: 0; text-transform: uppercase; }
    .clinic-sub { font-size: 11px; font-weight: 700; letter-spacing: 0.08em; color: #1e293b; text-transform: uppercase; margin: 2px 0 0; }
    .consultants-strip { display: grid; grid-template-columns: repeat(2, 1fr); gap: 8px; padding: 6px 0; border-bottom: 1px solid #cbd5e1; font-size: 10px; line-height: 1.3; }
    .muted { color: #475569; font-size: 11px; }
    .doc-box { text-align: right; flex-shrink: 0; }
    .header-right { display: flex; align-items: flex-start; gap: 12px; flex-shrink: 0; }
    .qr-box { display: flex; flex-direction: column; align-items: center; text-align: center; flex-shrink: 0; }
    .qr-label { font-size: 7px; font-weight: 800; letter-spacing: 0.05em; text-transform: uppercase; color: #334155; line-height: 1.1; margin-bottom: 2px; }
    .qr-img { width: ${paper === 'thermal' ? '48px' : paper === 'A5' ? '56px' : '64px'}; height: ${paper === 'thermal' ? '48px' : paper === 'A5' ? '56px' : '64px'}; object-fit: contain; display: block; }
    .doc-name { font-size: 14px; font-weight: 700; margin: 0; }
    .patient-grid { margin-top: 10px; border: 1px solid #cbd5e1; background: #f8fafc; border-radius: 4px; padding: 8px 10px; display: grid; grid-template-columns: repeat(2, 1fr); gap: 6px 14px; font-size: 11.5px; }
    .diagnosis-text { font-size: ${paper === 'thermal' ? '10.5pt' : paper === 'A5' ? '11.5pt' : '12.5pt'}; font-weight: 700; color: #0f172a; line-height: 1.35; margin-top: 2px; }
    .allergy-strip { margin-top: 8px; padding: 6px 10px; border-radius: 4px; font-size: 11px; border: 1px solid ${allergyStatus === 'documented' ? '#fca5a5' : '#cbd5e1'}; background: ${allergyStatus === 'documented' ? '#fef2f2' : '#f8fafc'}; color: ${allergyStatus === 'documented' ? '#991b1b' : '#334155'}; }
    .section { margin-top: 10px; padding-bottom: 8px; border-bottom: 1px solid #e2e8f0; page-break-inside: avoid; break-inside: avoid; }
    .box-section { margin-top: 10px; border: 1px solid #cbd5e1; border-radius: 4px; padding: 8px 10px; font-size: 11.5px; page-break-inside: avoid; break-inside: avoid; }
    .label { font-size: 10px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.08em; color: #475569; margin-bottom: 3px; }
    .stamp-grid { display: grid; gap: 8px; margin-top: 6px; }
    .stamp-box { border: 2px solid #1e1b4b; border-radius: 4px; padding: 7px 9px; background: rgba(238, 242, 255, 0.25); color: #1e1b4b; }
    .stamp-alert { border-color: #991b1b; background: rgba(254, 242, 242, 0.35); color: #7f1d1d; }
    .stamp-title { font-weight: 800; text-decoration: underline; text-transform: uppercase; font-size: 10.5px; margin-bottom: 2px; }
    .stamp-text { font-size: 10px; font-weight: 700; line-height: 1.35; }
    table { width: 100%; border-collapse: collapse; margin-top: 8px; font-size: 11px; }
    thead { display: table-header-group; }
    th { background: #f1f5f9; border: 1px solid #cbd5e1; padding: 6px 8px; text-align: left; font-size: 10px; text-transform: uppercase; color: #334155; }
    th.right, td.right { text-align: right; }
    td { border: 1px solid #e2e8f0; padding: 7px 8px; vertical-align: top; word-break: break-word; }
    tr.med-row { page-break-inside: avoid; break-inside: avoid; }
    .med-name { font-weight: 700; color: #0f172a; }
    .med-meta { font-size: 10px; color: #64748b; margin-top: 2px; }
    .footer-wrap { margin-top: auto; padding-top: 10px; border-top: 1px solid #cbd5e1; page-break-inside: avoid; break-inside: avoid; }
    .footer { display: flex; justify-content: space-between; align-items: flex-end; gap: 12px; }
    .letterhead-bottom { margin-top: 8px; padding-top: 8px; border-top: 1px solid #e2e8f0; display: grid; grid-template-columns: 2fr 1fr; gap: 8px; align-items: stretch; }
    .addr-box { border: 1px solid #94a3b8; border-radius: 4px; padding: 6px 9px; font-size: 9.5px; line-height: 1.35; color: #0f172a; }
    .insurance-box { background: #1e2952 !important; color: #ffffff !important; border-radius: 4px; padding: 6px 9px; display: flex; flex-direction: column; justify-content: center; align-items: center; text-align: center; font-size: 9.5px; font-weight: 800; line-height: 1.3; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
    .insurance-divider { width: 100%; border-top: 1px dashed rgba(255,255,255,0.65); margin: 4px 0; }
    .sig-line { border-top: 1px solid #64748b; padding-top: 4px; min-width: 200px; text-align: right; }
    .badge { display: inline-block; padding: 2px 6px; border-radius: 3px; font-size: 10px; font-weight: 700; margin-left: 6px; }
    .badge-danger { background: #fee2e2; color: #991b1b; }
    .badge-warn { background: #fef3c7; color: #92400e; }
    .badge-muted { background: #e2e8f0; color: #334155; }
    .no-print { margin: 10px auto 12px; max-width: 210mm; padding: 0 6mm; display: flex; justify-content: flex-end; gap: 8px; }
    @media print { .no-print { display: none !important; } body { padding: 0; } }
  </style>
</head>
<body>
  <div class="no-print">
    <button onclick="window.print()" style="padding: 8px 14px; background: #0f5132; color: #fff; border: none; border-radius: 6px; font-weight: 600; cursor: pointer;">Print / Save PDF</button>
  </div>

  <div class="rx-shell">
  <div class="rx-body">
  <div class="header">
    <div class="header-brand">
      <img class="hospital-logo" src="${HOSPITAL_LOGO_DATA_URI}" alt="Radhakrishna Hospital Logo" />
      <div>
        <h1 class="clinic-name">${esc(branding.hospitalName)}</h1>
        <p class="clinic-sub">${esc(branding.subtitle)}</p>
        <div class="muted">${esc(branding.address)}</div>
        <div class="muted"><strong>Ph : ${esc(branding.phone)}</strong> · ${esc(branding.email)}</div>
      </div>
    </div>
    <div class="header-right">
      <div class="doc-box">
        <p class="doc-name">${esc(docSnap.fullName || 'Dr. Pruthvesh R.')} ${statusBadge}</p>
        ${docSnap.qualification ? `<div class="muted">${esc(docSnap.qualification)}</div>` : ''}
        ${docSnap.specialization ? `<div class="muted">${esc(docSnap.specialization)}</div>` : ''}
        ${docSnap.regNumber ? `<div class="muted"><strong>${esc(docSnap.regNumber)}</strong></div>` : ''}
        ${rx.rx_number ? `<div class="muted">Ref: <strong>${esc(rx.rx_number)}</strong></div>` : ''}
      </div>
      <div class="qr-box">
        <div class="qr-label">Scan for Location</div>
        <img class="qr-img" src="${LOCATION_QR_DATA_URI}" alt="Scan for Hospital Location" />
      </div>
    </div>
  </div>

  <div class="consultants-strip">
    ${CLINIC_BRANDING.consultants
      .map(
        (doc) =>
          `<div><strong>${esc(doc.name)}</strong> <span style="color:#475569;font-weight:600;">${esc(doc.qualification)}</span><div style="color:#475569;">${esc(doc.specialization)} · <strong style="font-family:monospace;">${esc(doc.regNumber)}</strong></div></div>`
      )
      .join('')}
  </div>

  <div class="patient-grid">
    <div><span class="muted">Patient:</span> <strong>${esc(patSnap.name || 'Patient')}</strong></div>
    <div style="text-align:right;"><span class="muted">Age / Sex:</span> <strong>${patSnap.age ? `${esc(patSnap.age)} Y` : '—'}${patSnap.gender ? ` / ${esc(patSnap.gender)}` : ''}</strong></div>
    <div><span class="muted">UHID:</span> <strong>${esc(patSnap.uhid || '')}</strong></div>
    <div style="text-align:right;"><span class="muted">Date:</span> <strong>${esc(dateStr)}</strong> · ${esc(timeStr)}</div>
    ${rx.uaid ? `<div style="grid-column: 1 / -1;"><span class="muted">IP UAID:</span> <strong>${esc(rx.uaid)}</strong></div>` : ''}
  </div>

  ${allergyStatus !== 'not_recorded' ? `<div class="allergy-strip"><strong>Allergy Status:</strong> ${esc(allergyText)}</div>` : ''}

  ${rx.chief_complaints?.trim() ? `<div class="section"><div class="label">Chief Complaints</div><div>${esc(rx.chief_complaints)}</div></div>` : ''}
  ${rx.medical_history?.trim() ? `<div class="section"><div class="label">Relevant Medical History</div><div>${esc(rx.medical_history)}</div></div>` : ''}
  ${rx.current_medications?.trim() ? `<div class="section"><div class="label">Current Medications</div><div>${esc(rx.current_medications)}</div></div>` : ''}
  ${vitalParts.length > 0 ? `<div class="section"><div class="label">Vitals</div><div>${vitalParts.join(' &nbsp;|&nbsp; ')}</div></div>` : ''}
  ${rx.clinical_examination?.trim() ? `<div class="section"><div class="label">Clinical Examination</div><div>${esc(rx.clinical_examination)}</div></div>` : ''}
  ${rx.diagnosis?.trim() ? `<div class="section"><div class="label">Diagnosis</div><div class="diagnosis-text">${esc(rx.diagnosis)}</div></div>` : ''}

  ${rowsHtml ? `
  <div style="margin-top: 12px;">
    <div class="label" style="font-size: 12px; color: #0f5132;">&#8478; Prescribed Medications</div>
    <table>
      <thead>
        <tr>
          <th style="width:${showDoseColumn ? '28%' : '34%'};">Medicine &amp; Strength</th>
          ${showDoseColumn ? '<th style="width:14%;">Prescribed Dose</th>' : ''}
          <th style="width:${showDoseColumn ? '22%' : '26%'};">Frequency &amp; Timing</th>
          <th style="width:${showDoseColumn ? '22%' : '26%'};">Route / Instructions</th>
          <th class="right" style="width:14%;">Duration</th>
        </tr>
      </thead>
      <tbody>${rowsHtml}</tbody>
    </table>
  </div>` : ''}

  ${labTests.length > 0 ? `<div class="box-section"><div class="label">Investigations Recommended</div><div>${labTests.map((t, i) => `${i + 1}. ${esc(t)}`).join(' &nbsp;·&nbsp; ')}</div></div>` : ''}
  ${
    cleanAdviceLines.length > 0 || restrictionLines.length > 0 || activeStampCount > 0
      ? `<div class="box-section">
          ${cleanAdviceLines.length > 0 ? `<div class="label">Clinical Advice</div><div>${cleanAdviceLines.map((l, i) => `<div>${i + 1}. ${esc(l)}</div>`).join('')}</div>` : ''}
          ${restrictionLines.length > 0 ? `<div class="label" style="margin-top:${cleanAdviceLines.length > 0 ? '6px' : '0'};">Activity Restrictions</div><div>${restrictionLines.map((l) => `<div>• ${esc(l)}</div>`).join('')}</div>` : ''}
          ${stampGridHtml}
        </div>`
      : ''
  }
  ${followUpDisplay || rx.follow_up_instructions?.trim() ? `<div class="box-section"><span class="label" style="margin-right:6px;">Follow-Up:</span>${followUpDisplay ? `<strong>${esc(followUpDisplay)}</strong>` : ''}${rx.follow_up_instructions?.trim() ? ` — ${esc(rx.follow_up_instructions)}` : ''}</div>` : ''}
  ${rx.additional_note?.trim() ? `<div class="box-section"><span class="label" style="margin-right:6px;">Note:</span>${esc(rx.additional_note)}</div>` : ''}
  ${rx.amendment_reason?.trim() ? `<div class="box-section" style="background:#fffbeb;border-color:#fcd34d;color:#78350f;"><strong>Amendment Note:</strong> ${esc(rx.amendment_reason)}</div>` : ''}
  ${rx.cancelled_reason?.trim() ? `<div class="box-section" style="background:#fef2f2;border-color:#fca5a5;color:#7f1d1d;"><strong>Cancellation Reason:</strong> ${esc(rx.cancelled_reason)}</div>` : ''}

  </div>
  <div class="footer-wrap">
    <div class="footer">
      <div class="muted">Please follow the doctor&apos;s advice. Consult the hospital if symptoms worsen.</div>
      <div class="sig-line">
        <div style="height:26px;"></div>
        <div class="muted">Doctor&apos;s Signature / Seal</div>
        <div><strong>${esc(docSnap.fullName || 'Dr. Pruthvesh R.')}</strong></div>
        <div class="muted">${esc(docSnap.qualification || '')}${docSnap.regNumber ? ` · ${esc(docSnap.regNumber)}` : ''}</div>
      </div>
    </div>
    <div class="letterhead-bottom">
      <div class="addr-box">
        <div><strong>${esc(branding.address)}</strong></div>
        <div>${esc(branding.email)}</div>
        <div style="font-weight:800;margin-top:2px;">Ph : ${esc(branding.phone)} &nbsp; ${esc(branding.subtitle)}</div>
        <div style="color:#475569;margin-top:2px;">${esc(CLINIC_BRANDING.opdTimingsKannada)}</div>
      </div>
      <div class="insurance-box">
        <div>${esc(CLINIC_BRANDING.cashlessTitle)}</div>
        <div class="insurance-divider"></div>
        <div>${esc(CLINIC_BRANDING.schemeLine)}</div>
      </div>
    </div>
  </div>
  </div>
  ${options.autoPrint ? `<script>window.addEventListener('load', function () { setTimeout(function () { window.print(); }, 250); });</script>` : ''}
</body>
</html>`;
}
