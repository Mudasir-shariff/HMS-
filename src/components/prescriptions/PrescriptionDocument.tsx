'use client';

import {
  formatAllergySummary,
  formatStructuredMedicationRow,
} from '@/lib/prescriptions/formatting';
import { CLINIC_BRANDING, resolveClinicBranding } from '@/lib/clinic-branding';
import { formatClinicDateTime } from '@/lib/utils/date';
import type { StructuredPrescriptionPayload } from '@/lib/prescriptions/types';

interface PrescriptionDocumentProps {
  data: StructuredPrescriptionPayload;
  paperSize: 'A4' | 'A5' | 'thermal';
  hospitalName?: string;
  hospitalHeader?: string;
  hospitalAddress?: string;
  hospitalPhone?: string;
  hospitalEmail?: string;
  issuedAt?: string;
  token?: string | number;
}

export function PrescriptionDocument({
  data,
  paperSize,
  hospitalName,
  hospitalHeader,
  hospitalAddress,
  hospitalPhone,
  hospitalEmail,
  issuedAt,
}: PrescriptionDocumentProps) {
  const branding = resolveClinicBranding({
    hospital_name: hospitalName,
    prescription_header: hospitalHeader,
    address: hospitalAddress,
    phone: hospitalPhone,
    email: hospitalEmail,
  });
  const { dateStr, timeStr } = formatClinicDateTime(issuedAt);

  const rows = data.items.map(formatStructuredMedicationRow);
  const showDoseColumn = data.items.some((it) => Boolean(it.prescribedDose?.trim()));
  const allergyText = formatAllergySummary(data.allergyStatus, data.allergies);

  const vitals = data.vitals || {};
  const vitalEntries = [
    vitals.bp ? `BP: ${vitals.bp}` : '',
    vitals.pulse ? `Pulse: ${vitals.pulse}` : '',
    vitals.temperature ? `Temp: ${vitals.temperature}` : '',
    vitals.spo2 ? `SpO2: ${vitals.spo2}` : '',
    vitals.weight ? `Wt: ${vitals.weight}` : '',
    vitals.rbs ? `RBS: ${vitals.rbs}` : '',
  ].filter(Boolean);

  const adviceLines = (data.advice || '')
    .split(/\r?\n/)
    .map((s) => s.trim())
    .filter(Boolean);

  const restrictionLines = (data.activityRestrictions || '')
    .split(/\r?\n/)
    .map((s) => s.trim())
    .filter(Boolean);

  let followUpDisplay = '';
  if (data.followUpDate) {
    const fDate = new Date(data.followUpDate);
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
    paperSize === 'thermal'
      ? '@page { size: 80mm auto; margin: 2mm; }'
      : paperSize === 'A5'
      ? '@page { size: A5 portrait; margin: 4mm; }'
      : '@page { size: A4 portrait; margin: 5mm; }';

  const activeStampCount =
    (data.stampAvoid ? 1 : 0) +
    (data.stampNoMassage ? 1 : 0) +
    (data.stampAllergyAlert ? 1 : 0);

  if (paperSize === 'thermal') {
    return (
      <div
        id="printable-prescription"
        className="paper-thermal max-w-[76mm] p-3 text-black font-sans text-xs leading-tight mx-auto bg-white shadow-md border border-gray-300"
      >
        <style>{`@media print { ${pageCss} .hospital-logo-mark { border: none !important; outline: none !important; box-shadow: none !important; background: transparent !important; } }`}</style>

        <div className="pb-2 border-b border-dashed border-black space-y-1">
          <div className="flex items-start justify-center gap-2">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/hospital-logo.png"
              alt="Radhakrishna Hospital Logo"
              className="hospital-logo-mark w-8 h-8 shrink-0 object-contain border-0 outline-none shadow-none bg-transparent p-0"
              style={{
                border: 'none',
                outline: 'none',
                boxShadow: 'none',
                background: 'transparent',
              }}
            />
            <div className="text-left min-w-0">
              <h1 className="font-bold text-sm uppercase leading-tight">{branding.hospitalName}</h1>
              <p className="text-[8.5px] font-bold uppercase tracking-wider leading-tight">{branding.subtitle}</p>
            </div>
          </div>
          <div className="text-center space-y-0.5">
            <p className="text-[8.5px] text-gray-700 leading-snug">{branding.address}</p>
            <p className="text-[8.5px] text-gray-700 font-semibold">
              Ph : {branding.phone} · {branding.email}
            </p>
            <p className="text-[10px] font-bold uppercase pt-1 border-t border-dotted border-gray-400">
              OPD PRESCRIPTION {data.status !== 'finalised' ? `(${data.status.toUpperCase()})` : ''}
            </p>
          </div>
        </div>

        <div className="py-1.5 border-b border-dashed border-black text-[10px] space-y-0.5 avoid-break">
          <div className="flex justify-between gap-2">
            <span>Patient: <strong>{data.patientSnapshot.name}</strong></span>
            <span>{data.patientSnapshot.age ? `${data.patientSnapshot.age}Y` : ''}{data.patientSnapshot.gender ? ` / ${data.patientSnapshot.gender}` : ''}</span>
          </div>
          <div className="flex justify-between gap-2">
            <span>UHID: <strong>{data.patientSnapshot.uhid}</strong></span>
            <span>{data.rxNumber || ''}</span>
          </div>
          <div className="text-[9px] text-gray-700">
            Date: <strong>{dateStr}</strong> · {timeStr}
          </div>
          {data.allergyStatus !== 'not_recorded' && (
            <div className="text-[9px] font-medium">
              Allergies: {allergyText}
            </div>
          )}
        </div>

        <div className="py-1.5 border-b border-dashed border-black text-[10px] avoid-break">
          <div>Doctor: <strong>{data.doctorSnapshot.fullName}</strong></div>
          <div className="text-[9px] text-gray-700">
            {data.doctorSnapshot.qualification || ''}
            {data.doctorSnapshot.regNumber ? ` · ${data.doctorSnapshot.regNumber}` : ''}
          </div>
        </div>

        {data.diagnosis?.trim() && (
          <div className="py-1.5 border-b border-dashed border-black text-[11px] avoid-break">
            <span className="font-bold uppercase">Diagnosis: </span>
            <span className="font-bold">{data.diagnosis}</span>
          </div>
        )}

        {rows.length > 0 && (
          <div className="py-1.5 border-b border-dashed border-black">
            <div className="font-bold uppercase text-[10px] mb-1">℞ Medications:</div>
            <div className="divide-y divide-dotted divide-gray-300 space-y-1">
              {rows.map((r, idx) => (
                <div key={idx} className="pt-1 text-[9.5px] avoid-break">
                  <div className="flex justify-between font-bold gap-2">
                    <span className="break-words min-w-0">{idx + 1}. {r.medicineAndStrength}</span>
                    <span className="shrink-0">{r.duration}</span>
                  </div>
                  <div className="text-[9px] text-gray-700 pl-2">
                    {data.items[idx]?.prescribedDose?.trim() ? `${r.prescribedDose} · ` : ''}{r.frequencyAndTiming} · {r.routeAndInstructions}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {data.labTests.length > 0 && (
          <div className="py-1.5 border-b border-dashed border-black text-[9.5px] avoid-break">
            <div className="font-bold uppercase">Investigations:</div>
            <div>{data.labTests.map((t, i) => `${i + 1}. ${t}`).join(', ')}</div>
          </div>
        )}

        {(adviceLines.length > 0 || restrictionLines.length > 0 || data.stampAvoid || data.stampNoMassage || data.stampAllergyAlert) && (
          <div className="py-1.5 border-b border-dashed border-black text-[9.5px] avoid-break space-y-0.5">
            <div className="font-bold uppercase">Advice &amp; Precautions:</div>
            {adviceLines.map((l, i) => <p key={`adv-${i}`}>• {l}</p>)}
            {restrictionLines.map((l, i) => <p key={`rst-${i}`}>• {l}</p>)}
            {data.stampAvoid && <p>• AVOID: LIFTING, BENDING, ROAD TRAVEL, PROLONGED SITTINGS</p>}
            {data.stampNoMassage && <p>• NO MASSAGE · NO OINTMENT · NO HOT WATER</p>}
            {data.stampAllergyAlert && <p>• IF ALLERGY: STOP MEDICINES · SEEK MEDICAL ATTENTION · STAT TAB AVIL</p>}
          </div>
        )}

        {(followUpDisplay || data.followUpInstructions?.trim()) && (
          <div className="py-1.5 border-b border-dashed border-black text-[9.5px] avoid-break">
            <span className="font-bold uppercase">Follow-Up: </span>
            <span>{[followUpDisplay, data.followUpInstructions?.trim()].filter(Boolean).join(' — ')}</span>
          </div>
        )}

        <div className="pt-3 text-center text-[9.5px] avoid-break">
          <div className="h-5 border-b border-gray-400 w-28 mx-auto mb-1" />
          <p className="font-bold">{data.doctorSnapshot.fullName}</p>
          <p className="text-[8.5px] text-gray-600">Doctor&apos;s Signature / Seal</p>
          <div className="flex flex-col items-center mt-2">
            <span className="text-[7px] font-bold uppercase tracking-wider text-gray-700 mb-0.5">
              Scan for Location
            </span>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/location-qr.png"
              alt="Scan for Hospital Location"
              className="w-12 h-12 object-contain"
            />
          </div>
          <p className="text-[8px] font-bold uppercase mt-1.5 pt-1 border-t border-dotted border-gray-400">
            {CLINIC_BRANDING.cashlessTitle} · {CLINIC_BRANDING.schemeLine}
          </p>
        </div>
      </div>
    );
  }

  return (
    <div
      id="printable-prescription"
      className={`bg-white text-slate-900 font-sans mx-auto shadow-md border border-gray-300 flex flex-col justify-between ${
        paperSize === 'A5'
          ? 'paper-a5 w-full max-w-[148mm] min-h-0 sm:min-h-[210mm] print:min-h-[194mm] p-3.5 sm:p-5 print:p-5 text-[11px] sm:text-[10.5px]'
          : 'paper-a4 w-full max-w-[210mm] min-h-0 sm:min-h-[297mm] print:min-h-[277mm] p-3.5 sm:p-6 md:p-8 print:p-6 text-xs'
      }`}
    >
      <style>{`@media print { ${pageCss} thead { display: table-header-group; } .hospital-logo-mark { border: none !important; outline: none !important; box-shadow: none !important; background: transparent !important; } }`}</style>

      <div>
        {/* 1. Letterhead Header */}
        <div className="flex flex-col sm:flex-row sm:justify-between sm:items-start gap-3 pb-3 border-b-2 border-[#0f5132]">
          <div className="flex items-start gap-2.5 sm:gap-3.5 min-w-0">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/hospital-logo.png"
              alt="Radhakrishna Hospital Logo"
              className="hospital-logo-mark shrink-0 object-contain border-0 outline-none shadow-none bg-transparent p-0 w-[52px] h-[52px] sm:w-[64px] sm:h-[64px] print:w-[58px] print:h-[58px]"
              style={{
                border: 'none',
                outline: 'none',
                boxShadow: 'none',
                background: 'transparent',
              }}
            />
            <div className="min-w-0">
              <h1 className="text-xl sm:text-[22px] font-extrabold tracking-tight text-[#0f5132] uppercase leading-tight">
                {branding.hospitalName}
              </h1>
              <p className="text-[11px] font-bold tracking-[0.08em] text-slate-800 uppercase mt-0.5">
                {branding.subtitle}
              </p>
              <p className="text-[11px] text-slate-700 mt-1 max-w-md leading-snug">{branding.address}</p>
              <p className="text-[11px] text-slate-800 font-semibold mt-0.5">
                Ph : {branding.phone} · Email: {branding.email}
              </p>
            </div>
          </div>

          <div className="flex items-start justify-between sm:justify-end gap-3 shrink-0 w-full sm:w-auto">
            <div className="sm:text-right min-w-0">
              <div className="flex sm:justify-end items-center gap-2">
                <p className="text-sm sm:text-base font-bold text-slate-900 leading-tight">
                  {data.doctorSnapshot.fullName}
                </p>
                {data.status !== 'finalised' && (
                  <span className="text-[10px] font-bold uppercase px-1.5 py-0.5 rounded bg-amber-100 text-amber-900 border border-amber-300">
                    {data.status}
                  </span>
                )}
              </div>
              {data.doctorSnapshot.qualification && (
                <p className="text-[11px] font-semibold text-slate-700 mt-0.5">
                  {data.doctorSnapshot.qualification}
                </p>
              )}
              {data.doctorSnapshot.specialization && (
                <p className="text-[11px] text-slate-600">{data.doctorSnapshot.specialization}</p>
              )}
              {data.doctorSnapshot.regNumber && (
                <p className="text-[11px] font-mono font-semibold text-slate-800 mt-0.5">
                  {data.doctorSnapshot.regNumber}
                </p>
              )}
              {data.rxNumber && (
                <p className="text-[10.5px] font-mono text-slate-600 mt-0.5">
                  Ref: <strong>{data.rxNumber}</strong>
                </p>
              )}
            </div>

            <div className="shrink-0 flex flex-col items-center text-center">
              <span className="text-[7px] font-extrabold uppercase tracking-wider text-slate-700 leading-none mb-0.5">
                Scan for Location
              </span>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/location-qr.png"
                alt="Scan for Hospital Location"
                className="w-[56px] h-[56px] sm:w-[64px] sm:h-[64px] print:w-[60px] print:h-[60px] object-contain"
              />
            </div>
          </div>
        </div>

        {/* Clinic Consultants Letterhead Strip */}
        <div className="grid grid-cols-1 sm:grid-cols-2 print:grid-cols-2 gap-2 py-1.5 border-b border-slate-200 text-[10px] avoid-break">
          {CLINIC_BRANDING.consultants.map((doc) => (
            <div key={doc.name} className="leading-tight">
              <span className="font-bold text-slate-900">{doc.name}</span>{' '}
              <span className="text-slate-600 font-semibold">{doc.qualification}</span>
              <p className="text-slate-600">
                {doc.specialization} · <span className="font-mono font-semibold">{doc.regNumber}</span>
              </p>
            </div>
          ))}
        </div>

        {/* 2. Patient & Consultation Metadata (Auto Date · No Mobile / No Token) */}
        <div className="mt-3 rounded border border-slate-300 bg-slate-50/70 px-3 sm:px-3.5 py-2.5 text-xs avoid-break">
          <div className="grid grid-cols-1 sm:grid-cols-2 print:grid-cols-2 gap-x-4 gap-y-1.5">
            <div>
              <span className="text-slate-500">Patient: </span>
              <strong className="font-bold text-slate-900">{data.patientSnapshot.name}</strong>
            </div>
            <div className="sm:text-right print:text-right">
              <span className="text-slate-500">Age / Sex: </span>
              <strong className="font-semibold text-slate-900">
                {data.patientSnapshot.age ? `${data.patientSnapshot.age} Y` : '—'}
                {data.patientSnapshot.gender ? ` / ${data.patientSnapshot.gender}` : ''}
              </strong>
            </div>
            <div>
              <span className="text-slate-500">UHID: </span>
              <strong className="font-mono font-bold text-slate-900">{data.patientSnapshot.uhid}</strong>
            </div>
            <div className="sm:text-right print:text-right text-slate-700">
              <span className="text-slate-500">Date: </span>
              <strong className="font-semibold text-slate-900">{dateStr}</strong>
              <span className="text-slate-600"> · {timeStr}</span>
            </div>
          </div>
          {data.uaid && (
            <div className="mt-1.5 pt-1 border-t border-slate-200/80 text-[11px]">
              <span className="text-slate-500">IP UAID: </span>
              <strong className="font-mono font-semibold text-slate-900">{data.uaid}</strong>
            </div>
          )}
        </div>

        {/* 3. Explicit Allergy Status Banner (Shown When Recorded) */}
        {data.allergyStatus !== 'not_recorded' && (
          <div
            className={`mt-2 rounded border px-3 py-1 text-[11px] avoid-break ${
              data.allergyStatus === 'documented'
                ? 'border-red-300 bg-red-50 text-red-900 font-semibold'
                : 'border-slate-200 bg-slate-50 text-slate-700'
            }`}
          >
            <strong>Allergy Status:</strong> {allergyText}
          </div>
        )}

        {/* 4. Optional Clinical Documentation Sections (Auto-Hidden When Empty) */}
        {(data.chiefComplaints?.trim() ||
          data.medicalHistory?.trim() ||
          data.currentMedications?.trim() ||
          vitalEntries.length > 0 ||
          data.clinicalExamination?.trim()) && (
          <div className="mt-2.5 border border-slate-200 rounded px-3 py-2 space-y-1 text-[11.5px] avoid-break">
            {data.chiefComplaints?.trim() && (
              <p><strong className="text-slate-700">Chief Complaints:</strong> {data.chiefComplaints}</p>
            )}
            {data.medicalHistory?.trim() && (
              <p><strong className="text-slate-700">Relevant History:</strong> {data.medicalHistory}</p>
            )}
            {data.currentMedications?.trim() && (
              <p><strong className="text-slate-700">Current Medications:</strong> {data.currentMedications}</p>
            )}
            {vitalEntries.length > 0 && (
              <p><strong className="text-slate-700">Vitals:</strong> {vitalEntries.join('  |  ')}</p>
            )}
            {data.clinicalExamination?.trim() && (
              <p><strong className="text-slate-700">Examination:</strong> {data.clinicalExamination}</p>
            )}
          </div>
        )}

        {/* 5. Diagnosis (Larger Emphasis Font — Only Displayed When Entered) */}
        {data.diagnosis?.trim() && (
          <div className="py-2.5 border-b border-slate-200 avoid-break">
            <span className="text-[11px] sm:text-xs font-bold uppercase tracking-wider text-slate-600 mr-2">
              Diagnosis:
            </span>
            <span
              className={`font-bold text-slate-950 leading-snug ${
                paperSize === 'A5' ? 'text-[14px] sm:text-[15px]' : 'text-[15px] sm:text-[16px]'
              }`}
            >
              {data.diagnosis}
            </span>
          </div>
        )}

        {/* 6. Structured Rx Table (Repeats Table Header on Multi-Page Print) */}
        {rows.length > 0 && (
          <div className="py-3">
            <div className="flex items-center gap-2 mb-2">
              <span className="text-xl font-serif font-bold text-[#0f5132] leading-none">℞</span>
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-700">
                Prescribed Medications
              </span>
            </div>

            {/* Mobile-Friendly Card View (Screen <640px only; hidden on print) */}
            <div className="sm:hidden print:hidden space-y-2">
              {rows.map((r, idx) => (
                <div key={idx} className="rounded border border-slate-200 bg-slate-50/50 p-2.5 text-xs space-y-1">
                  <div className="flex items-start justify-between gap-2">
                    <p className="font-bold text-slate-900 break-words leading-snug">
                      {idx + 1}. {r.medicineAndStrength}
                    </p>
                    <span className="shrink-0 font-bold text-slate-900 bg-white px-1.5 py-0.5 rounded border border-slate-200 text-[10.5px]">
                      {r.duration}
                    </span>
                  </div>
                  {r.secondaryMeta && <p className="text-[10px] text-slate-500">{r.secondaryMeta}</p>}
                  <p className="text-[11px] text-slate-800">
                    {data.items[idx]?.prescribedDose?.trim() ? (
                      <>
                        <span className="font-semibold">{r.prescribedDose}</span> ·{' '}
                      </>
                    ) : null}
                    {r.frequencyAndTiming}
                  </p>
                  <p className="text-[10.5px] text-slate-600">{r.routeAndInstructions}</p>
                </div>
              ))}
            </div>

            {/* Print & Desktop Structured Rx Table */}
            <div className="hidden sm:block print:block overflow-x-auto">
              <table className="w-full border-collapse border border-slate-300 text-[11px]">
                <thead className="bg-slate-100">
                  <tr>
                    <th className={`border border-slate-300 px-2.5 py-2 text-left font-bold uppercase text-[10px] text-slate-700 ${showDoseColumn ? 'w-[28%]' : 'w-[34%]'}`}>
                      Medicine &amp; Strength
                    </th>
                    {showDoseColumn && (
                      <th className="border border-slate-300 px-2.5 py-2 text-left font-bold uppercase text-[10px] text-slate-700 w-[14%]">
                        Prescribed Dose
                      </th>
                    )}
                    <th className={`border border-slate-300 px-2.5 py-2 text-left font-bold uppercase text-[10px] text-slate-700 ${showDoseColumn ? 'w-[22%]' : 'w-[26%]'}`}>
                      Frequency &amp; Timing
                    </th>
                    <th className={`border border-slate-300 px-2.5 py-2 text-left font-bold uppercase text-[10px] text-slate-700 ${showDoseColumn ? 'w-[22%]' : 'w-[26%]'}`}>
                      Route / Instructions
                    </th>
                    <th className="border border-slate-300 px-2.5 py-2 text-right font-bold uppercase text-[10px] text-slate-700 w-[14%]">
                      Duration
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r, idx) => (
                    <tr key={idx} className="avoid-break">
                      <td className="border border-slate-200 px-2.5 py-2 align-top">
                        <p className="font-bold text-slate-900 break-words leading-snug">
                          {idx + 1}. {r.medicineAndStrength}
                        </p>
                        {r.secondaryMeta && (
                          <p className="text-[10px] text-slate-500 mt-0.5 break-words">{r.secondaryMeta}</p>
                        )}
                      </td>
                      {showDoseColumn && (
                        <td className="border border-slate-200 px-2.5 py-2 align-top font-semibold text-slate-800 break-words">
                          {r.prescribedDose}
                        </td>
                      )}
                      <td className="border border-slate-200 px-2.5 py-2 align-top text-slate-800 break-words">
                        {r.frequencyAndTiming}
                      </td>
                      <td className="border border-slate-200 px-2.5 py-2 align-top text-slate-700 break-words">
                        {r.routeAndInstructions}
                      </td>
                      <td className="border border-slate-200 px-2.5 py-2 align-top text-right font-semibold text-slate-900">
                        {r.duration}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* 7. Investigations / Lab Tests (Hidden When Empty) */}
        {data.labTests.length > 0 && (
          <div className="my-2 p-2.5 rounded border border-slate-300 bg-slate-50/50 text-xs avoid-break">
            <p className="font-bold text-slate-800 uppercase mb-1 text-[10px] tracking-wider">
              Investigations Recommended
            </p>
            <p className="text-slate-800 text-[11.5px]">
              {data.labTests.map((t, idx) => `${idx + 1}. ${t}`).join('   ·   ')}
            </p>
          </div>
        )}

        {/* 8. Advice & Activity Restrictions (Only Shown When Doctor Entered) */}
        {(adviceLines.length > 0 ||
          restrictionLines.length > 0 ||
          data.stampAvoid ||
          data.stampNoMassage ||
          data.stampAllergyAlert) && (
          <div className="border border-slate-300 rounded p-3 my-2 text-xs avoid-break space-y-2">
            {adviceLines.length > 0 && (
              <div>
                <p className="font-bold text-slate-800 uppercase mb-1 text-[10px] tracking-wider">
                  Clinical Advice
                </p>
                <div className="space-y-0.5 text-slate-800 text-[11.5px]">
                  {adviceLines.map((line, idx) => (
                    <p key={idx}>{idx + 1}. {line}</p>
                  ))}
                </div>
              </div>
            )}

            {restrictionLines.length > 0 && (
              <div>
                <p className="font-bold text-slate-800 uppercase mb-1 text-[10px] tracking-wider">
                  Activity Restrictions
                </p>
                <div className="space-y-0.5 text-slate-800 text-[11.5px]">
                  {restrictionLines.map((line, idx) => (
                    <p key={idx}>• {line}</p>
                  ))}
                </div>
              </div>
            )}

            {activeStampCount > 0 && (
              <div
                className={`pt-2 border-t border-slate-200 grid gap-2 ${
                  activeStampCount === 1
                    ? 'grid-cols-1'
                    : activeStampCount === 2
                    ? 'grid-cols-1 sm:grid-cols-2'
                    : 'grid-cols-1 sm:grid-cols-3'
                }`}
              >
                {data.stampAvoid && (
                  <div className="border-2 border-indigo-900 rounded p-2 bg-indigo-50/20 text-indigo-950">
                    <p className="font-extrabold uppercase underline text-[10.5px] mb-0.5">AVOID</p>
                    <p className="text-[10px] font-bold leading-snug">
                      1. LIFTING · 2. BENDING · 3. ROAD TRAVEL · 4. PROLONGED SITTINGS
                    </p>
                  </div>
                )}
                {data.stampNoMassage && (
                  <div className="border-2 border-indigo-900 rounded p-2 bg-indigo-50/20 text-indigo-950 flex items-center">
                    <p className="text-[10.5px] font-extrabold leading-snug">
                      ☞ NO MASSAGE · ☞ NO OINTMENT · ☞ NO HOT WATER
                    </p>
                  </div>
                )}
                {data.stampAllergyAlert && (
                  <div className="border-2 border-red-800 rounded p-2 bg-red-50/30 text-red-950">
                    <p className="font-extrabold uppercase underline text-[10.5px] mb-0.5">IF ALLERGY</p>
                    <p className="text-[10px] font-bold leading-snug">
                      STOP MEDICINES · SEEK MEDICAL ATTENTION · STAT TAB AVIL
                    </p>
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* 9. Follow-Up & Additional Note (Hidden When Empty) */}
        {(followUpDisplay || data.followUpInstructions?.trim() || data.additionalNote?.trim()) && (
          <div className="border border-slate-300 rounded px-3 py-2 my-2 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2 avoid-break">
            {(followUpDisplay || data.followUpInstructions?.trim()) && (
              <div>
                <span className="font-bold text-slate-800 uppercase text-[10px] tracking-wider">Follow-Up: </span>
                <span className="text-slate-900 font-medium">
                  {[followUpDisplay, data.followUpInstructions?.trim()].filter(Boolean).join(' — ')}
                </span>
              </div>
            )}
            {data.additionalNote?.trim() && (
              <div className="text-[11px] text-slate-700">
                <span className="font-semibold">Note: </span>
                <span>{data.additionalNote}</span>
              </div>
            )}
          </div>
        )}

        {data.amendmentReason?.trim() && (
          <div className="rounded border border-amber-300 bg-amber-50 px-3 py-1.5 my-2 text-[11px] text-amber-950 avoid-break">
            <strong>Amendment Note:</strong> {data.amendmentReason}
          </div>
        )}
      </div>

      {/* 10. Signature Block + Official Bottom Letterhead Strip (Anchored at Bottom of Sheet) */}
      <div className="mt-auto pt-4 border-t border-slate-300 signature-block avoid-break space-y-2.5">
        <div className="flex flex-col sm:flex-row justify-between items-end gap-4 text-xs">
          <div className="text-[10.5px] text-slate-600 max-w-sm">
            <p className="italic">Please follow the doctor&apos;s advice. Consult the hospital if symptoms worsen.</p>
          </div>
          <div className="text-right min-w-[220px]">
            <div className="h-9" />
            <p className="text-[11px] text-slate-600 border-t border-slate-400 pt-1 font-semibold">
              Doctor&apos;s Signature / Seal
            </p>
            <p className="font-bold text-sm text-slate-900 mt-0.5">{data.doctorSnapshot.fullName}</p>
            <p className="text-[10.5px] text-slate-700">
              {[data.doctorSnapshot.qualification, data.doctorSnapshot.regNumber].filter(Boolean).join(' · ')}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-12 print:grid-cols-12 gap-2 pt-2 border-t border-slate-200 items-stretch">
          <div className="sm:col-span-8 print:col-span-8 border border-slate-400 rounded px-2.5 py-1.5 text-[10px] leading-snug text-slate-900">
            <p className="font-semibold">{branding.address}</p>
            <p className="text-slate-700">{branding.email}</p>
            <p className="font-bold text-slate-950 mt-0.5">
              Ph : {branding.phone} &nbsp; {branding.subtitle}
            </p>
            <p className="text-[9.5px] text-slate-700 mt-0.5">{CLINIC_BRANDING.opdTimingsKannada}</p>
          </div>

          <div
            className="sm:col-span-4 print:col-span-4 rounded px-2.5 py-1.5 flex flex-col justify-center items-center text-center"
            style={{ backgroundColor: '#1e2952', color: '#ffffff' }}
          >
            <p className="text-[9.5px] font-extrabold uppercase leading-tight tracking-wide">
              {CLINIC_BRANDING.cashlessTitle}
            </p>
            <div className="w-full border-t border-dashed border-white/60 my-1" />
            <p className="text-[9.5px] font-extrabold uppercase leading-tight tracking-wide">
              {CLINIC_BRANDING.schemeLine}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
