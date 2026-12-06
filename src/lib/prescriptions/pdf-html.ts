import {
  convertDbItemToStructured,
  formatAllergySummary,
  formatStructuredMedicationRow,
} from './formatting';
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
}

export function renderPrescriptionPrintHtml(
  rx: Prescription,
  options: PdfRenderOptions = {}
): string {
  const paper = options.paperSize || 'A4';
  const docSnap: any = rx.doctor_snapshot || {};
  const patSnap: any = rx.patient_snapshot || {};
  const items: StructuredMedicationItem[] = Array.isArray(rx.items)
    ? rx.items.map((it: any) => (it.dosageForm ? it : convertDbItemToStructured(it)))
    : [];

  const rows = items.map(formatStructuredMedicationRow);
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

  const labTests = Array.isArray(rx.lab_tests) ? rx.lab_tests.map((l) => l.test_name).filter(Boolean) : [];
  const dateObj = new Date(rx.finalised_at || rx.created_at || Date.now());
  const dateStr = dateObj.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
  const timeStr = dateObj.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true });

  const pageCss =
    paper === 'thermal'
      ? '@page { size: 80mm auto; margin: 3mm; } body { max-width: 74mm; margin: 0 auto; font-size: 9pt; } .rx-shell { display: block; }'
      : paper === 'A5'
      ? '@page { size: A5 portrait; margin: 6mm; } body { max-width: 136mm; margin: 0 auto; font-size: 9.5pt; } .rx-shell { min-height: 194mm; display: flex; flex-direction: column; justify-content: space-between; }'
      : '@page { size: A4 portrait; margin: 8mm; } body { max-width: 194mm; margin: 0 auto; font-size: 10pt; } .rx-shell { min-height: 277mm; display: flex; flex-direction: column; justify-content: space-between; }';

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
        <td>${esc(r.prescribedDose)}</td>
        <td>${esc(r.frequencyAndTiming)}</td>
        <td>${esc(r.routeAndInstructions)}</td>
        <td class="right">${esc(r.duration)}</td>
      </tr>`
          )
          .join('')
      : '';

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>Prescription ${esc(rx.rx_number || rx.id)}</title>
  <style>
    ${pageCss}
    * { box-sizing: border-box; }
    body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; color: #0f172a; line-height: 1.4; padding: 8px; }
    .header { display: flex; justify-content: space-between; align-items: flex-start; gap: 16px; border-bottom: 2px solid #0f5132; padding-bottom: 10px; }
    .clinic-name { font-size: 18px; font-weight: 800; color: #0f5132; margin: 0; text-transform: uppercase; }
    .clinic-sub { font-size: 11px; font-weight: 700; letter-spacing: 0.14em; color: #334155; text-transform: uppercase; margin: 2px 0 0; }
    .muted { color: #475569; font-size: 11px; }
    .doc-box { text-align: right; }
    .doc-name { font-size: 14px; font-weight: 700; margin: 0; }
    .patient-grid { margin-top: 10px; border: 1px solid #cbd5e1; background: #f8fafc; border-radius: 4px; padding: 8px 10px; display: grid; grid-template-columns: repeat(3, 1fr); gap: 6px 12px; font-size: 11.5px; }
    .allergy-strip { margin-top: 8px; padding: 6px 10px; border-radius: 4px; font-size: 11px; border: 1px solid ${allergyStatus === 'documented' ? '#fca5a5' : '#cbd5e1'}; background: ${allergyStatus === 'documented' ? '#fef2f2' : '#f8fafc'}; color: ${allergyStatus === 'documented' ? '#991b1b' : '#334155'}; }
    .section { margin-top: 10px; padding-bottom: 8px; border-bottom: 1px solid #e2e8f0; page-break-inside: avoid; break-inside: avoid; }
    .label { font-size: 10px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.08em; color: #475569; margin-bottom: 3px; }
    table { width: 100%; border-collapse: collapse; margin-top: 8px; font-size: 11px; }
    thead { display: table-header-group; }
    th { background: #f1f5f9; border: 1px solid #cbd5e1; padding: 6px 8px; text-align: left; font-size: 10px; text-transform: uppercase; color: #334155; }
    th.right, td.right { text-align: right; }
    td { border: 1px solid #e2e8f0; padding: 7px 8px; vertical-align: top; word-break: break-word; }
    tr.med-row { page-break-inside: avoid; break-inside: avoid; }
    .med-name { font-weight: 700; color: #0f172a; }
    .med-meta { font-size: 10px; color: #64748b; margin-top: 2px; }
    .footer { margin-top: auto; padding-top: 12px; border-top: 1px solid #cbd5e1; display: flex; justify-content: space-between; align-items: flex-end; page-break-inside: avoid; break-inside: avoid; }
    .sig-line { border-top: 1px solid #64748b; padding-top: 4px; min-width: 200px; text-align: right; }
    .badge { display: inline-block; padding: 2px 6px; border-radius: 3px; font-size: 10px; font-weight: 700; margin-left: 6px; }
    .badge-danger { background: #fee2e2; color: #991b1b; }
    .badge-warn { background: #fef3c7; color: #92400e; }
    .badge-muted { background: #e2e8f0; color: #334155; }
    .no-print { margin-bottom: 12px; display: flex; justify-content: flex-end; gap: 8px; }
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
    <div>
      <h1 class="clinic-name">${esc(options.hospitalName || 'RADHAKRISHNA HOSPITAL')}</h1>
      <p class="clinic-sub">${esc(options.hospitalSubtitle || 'MULTISPECIALITY CARE')}</p>
      ${options.hospitalAddress ? `<div class="muted">${esc(options.hospitalAddress)}</div>` : ''}
      ${options.hospitalPhone ? `<div class="muted">Ph: ${esc(options.hospitalPhone)}</div>` : ''}
    </div>
    <div class="doc-box">
      <p class="doc-name">${esc(docSnap.fullName || 'Dr. Pruthvesh R.')} ${statusBadge}</p>
      ${docSnap.qualification ? `<div class="muted">${esc(docSnap.qualification)}</div>` : ''}
      ${docSnap.specialization ? `<div class="muted">${esc(docSnap.specialization)}</div>` : ''}
      ${docSnap.regNumber ? `<div class="muted"><strong>${esc(docSnap.regNumber)}</strong></div>` : ''}
      ${rx.rx_number ? `<div class="muted">Ref: <strong>${esc(rx.rx_number)}</strong></div>` : ''}
    </div>
  </div>

  <div class="patient-grid">
    <div><span class="muted">Patient:</span> <strong>${esc(patSnap.name || 'Patient')}</strong></div>
    <div><span class="muted">Age / Sex:</span> <strong>${esc(patSnap.age ?? '')}${patSnap.age ? ' Y' : ''}${patSnap.gender ? ` / ${esc(patSnap.gender)}` : ''}</strong></div>
    <div style="text-align:right;"><span class="muted">UHID:</span> <strong>${esc(patSnap.uhid || '')}</strong></div>
    <div><span class="muted">Mobile:</span> ${esc(patSnap.phone || '—')}</div>
    <div><span class="muted">Date:</span> ${esc(dateStr)} · ${esc(timeStr)}</div>
    <div style="text-align:right;"><span class="muted">Status:</span> <strong>${esc((rx.status || 'finalised').toUpperCase())}</strong></div>
  </div>

  <div class="allergy-strip">
    <strong>Allergy Status:</strong> ${esc(allergyText)}
  </div>

  ${rx.chief_complaints?.trim() ? `<div class="section"><div class="label">Chief Complaints</div><div>${esc(rx.chief_complaints)}</div></div>` : ''}
  ${rx.medical_history?.trim() ? `<div class="section"><div class="label">Relevant Medical History</div><div>${esc(rx.medical_history)}</div></div>` : ''}
  ${rx.current_medications?.trim() ? `<div class="section"><div class="label">Current Medications</div><div>${esc(rx.current_medications)}</div></div>` : ''}
  ${vitalParts.length > 0 ? `<div class="section"><div class="label">Vitals</div><div>${vitalParts.join(' &nbsp;|&nbsp; ')}</div></div>` : ''}
  ${rx.clinical_examination?.trim() ? `<div class="section"><div class="label">Clinical Examination</div><div>${esc(rx.clinical_examination)}</div></div>` : ''}
  ${rx.diagnosis?.trim() ? `<div class="section"><div class="label">${rx.diagnosis_type === 'confirmed' ? 'Confirmed Diagnosis' : 'Provisional Diagnosis'}</div><div><strong>${esc(rx.diagnosis)}</strong></div></div>` : ''}

  ${rowsHtml ? `
  <div style="margin-top: 12px;">
    <div class="label" style="font-size: 12px; color: #0f5132;">&#8478; Prescribed Medications</div>
    <table>
      <thead>
        <tr>
          <th style="width:28%;">Medicine &amp; Strength</th>
          <th style="width:14%;">Prescribed Dose</th>
          <th style="width:22%;">Frequency &amp; Timing</th>
          <th style="width:22%;">Route / Instructions</th>
          <th class="right" style="width:14%;">Duration</th>
        </tr>
      </thead>
      <tbody>${rowsHtml}</tbody>
    </table>
  </div>` : ''}

  ${labTests.length > 0 ? `<div class="section"><div class="label">Investigations Recommended</div><div>${labTests.map((t, i) => `${i + 1}. ${esc(t)}`).join(' &nbsp;·&nbsp; ')}</div></div>` : ''}
  ${rx.notes?.trim() ? `<div class="section"><div class="label">Advice &amp; Precautions</div><div style="white-space:pre-line;">${esc(rx.notes)}</div></div>` : ''}
  ${rx.follow_up_date || rx.follow_up_instructions?.trim() ? `<div class="section"><div class="label">Follow-Up</div><div>${rx.follow_up_date ? `<strong>${esc(new Date(rx.follow_up_date).toLocaleDateString('en-IN', { day: '2-digit', month: 'long', year: 'numeric' }))}</strong>` : ''}${rx.follow_up_instructions?.trim() ? ` — ${esc(rx.follow_up_instructions)}` : ''}</div></div>` : ''}
  ${rx.additional_note?.trim() ? `<div class="section"><div class="label">Additional Note</div><div>${esc(rx.additional_note)}</div></div>` : ''}
  ${rx.amendment_reason?.trim() ? `<div class="section"><div class="label">Amendment Reason</div><div>${esc(rx.amendment_reason)}</div></div>` : ''}
  ${rx.cancelled_reason?.trim() ? `<div class="section"><div class="label">Cancellation Reason</div><div>${esc(rx.cancelled_reason)}</div></div>` : ''}

  </div>
  <div class="footer">
    <div class="muted">Please follow the doctor&apos;s instructions. Consult the hospital if symptoms worsen.</div>
    <div class="sig-line">
      <div style="height:28px;"></div>
      <div class="muted">Doctor&apos;s Signature / Seal</div>
      <div><strong>${esc(docSnap.fullName || 'Dr. Pruthvesh R.')}</strong></div>
      <div class="muted">${esc(docSnap.qualification || '')}${docSnap.regNumber ? ` · ${esc(docSnap.regNumber)}` : ''}</div>
    </div>
  </div>
  </div>
</body>
</html>`;
}
