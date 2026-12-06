import type { Doctor, Patient, Visit } from '@/lib/types/database';
import { isTodayOrWithin24Hours } from './date';

export interface ExcelSheetInput {
  name: string;
  headers: string[];
  rows: (string | number | boolean | null | undefined)[][];
}

const CRC32_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
})();

function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    crc = CRC32_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function sanitizeSpreadsheetText(raw: string): string {
  // Prevent CSV/Excel formula injection while preserving valid negative numbers
  if (/^[=+\-@\t\r]/.test(raw)) {
    return `'${raw}`;
  }
  return raw;
}

function toExcelColName(indexZeroBased: number): string {
  let n = indexZeroBased + 1;
  let col = '';
  while (n > 0) {
    const rem = (n - 1) % 26;
    col = String.fromCharCode(65 + rem) + col;
    n = Math.floor((n - 1) / 26);
  }
  return col;
}

function buildWorksheetXml(sheet: ExcelSheetInput): string {
  const colWidths = sheet.headers.map((h, colIdx) => {
    let maxLen = h.length;
    for (const row of sheet.rows) {
      const cellStr = row[colIdx] === null || row[colIdx] === undefined ? '' : String(row[colIdx]);
      if (cellStr.length > maxLen) maxLen = cellStr.length;
    }
    return Math.min(48, Math.max(10, maxLen + 3));
  });

  const colsXml = colWidths
    .map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`)
    .join('');

  const buildRowXml = (
    cells: (string | number | boolean | null | undefined)[],
    rowNum: number,
    isHeader: boolean
  ) => {
    const cellsXml = cells
      .map((val, colIdx) => {
        const ref = `${toExcelColName(colIdx)}${rowNum}`;
        if (val === null || val === undefined || val === '') {
          return isHeader
            ? `<c r="${ref}" t="inlineStr" s="1"><is><t></t></is></c>`
            : `<c r="${ref}" t="inlineStr"><is><t></t></is></c>`;
        }
        if (typeof val === 'number' && Number.isFinite(val) && !isHeader) {
          return `<c r="${ref}"><v>${val}</v></c>`;
        }
        const rawText = typeof val === 'boolean' ? (val ? 'Yes' : 'No') : String(val);
        const safeText = isHeader ? rawText : sanitizeSpreadsheetText(rawText);
        const styleAttr = isHeader ? ' s="1"' : '';
        return `<c r="${ref}" t="inlineStr"${styleAttr}><is><t xml:space="preserve">${escapeXml(safeText)}</t></is></c>`;
      })
      .join('');
    return `<row r="${rowNum}">${cellsXml}</row>`;
  };

  const allRows = [
    buildRowXml(sheet.headers, 1, true),
    ...sheet.rows.map((r, idx) => buildRowXml(r, idx + 2, false)),
  ].join('');

  return (
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
    `<cols>${colsXml}</cols>` +
    `<sheetData>${allRows}</sheetData>` +
    '</worksheet>'
  );
}

function buildZipStore(entries: { path: string; content: string }[]): Uint8Array {
  const encoder = new TextEncoder();
  const localParts: Uint8Array[] = [];
  const centralParts: Uint8Array[] = [];
  let offset = 0;

  for (const entry of entries) {
    const nameBytes = encoder.encode(entry.path);
    const dataBytes = encoder.encode(entry.content);
    const crc = crc32(dataBytes);

    const localHeader = new Uint8Array(30 + nameBytes.length);
    const lv = new DataView(localHeader.buffer);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(4, 20, true);
    lv.setUint16(6, 0x0800, true); // UTF-8 filenames
    lv.setUint16(8, 0, true); // STORE (no compression)
    lv.setUint16(10, 0, true);
    lv.setUint16(12, 0, true);
    lv.setUint32(14, crc, true);
    lv.setUint32(18, dataBytes.length, true);
    lv.setUint32(22, dataBytes.length, true);
    lv.setUint16(26, nameBytes.length, true);
    lv.setUint16(28, 0, true);
    localHeader.set(nameBytes, 30);

    const centralHeader = new Uint8Array(46 + nameBytes.length);
    const cv = new DataView(centralHeader.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint16(8, 0x0800, true);
    cv.setUint16(10, 0, true);
    cv.setUint16(12, 0, true);
    cv.setUint16(14, 0, true);
    cv.setUint32(16, crc, true);
    cv.setUint32(20, dataBytes.length, true);
    cv.setUint32(24, dataBytes.length, true);
    cv.setUint16(28, nameBytes.length, true);
    cv.setUint16(30, 0, true);
    cv.setUint16(32, 0, true);
    cv.setUint16(34, 0, true);
    cv.setUint16(36, 0, true);
    cv.setUint32(38, 0, true);
    cv.setUint32(42, offset, true);
    centralHeader.set(nameBytes, 46);

    localParts.push(localHeader, dataBytes);
    centralParts.push(centralHeader);
    offset += localHeader.length + dataBytes.length;
  }

  const centralSize = centralParts.reduce((acc, p) => acc + p.length, 0);
  const eocd = new Uint8Array(22);
  const ev = new DataView(eocd.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(4, 0, true);
  ev.setUint16(6, 0, true);
  ev.setUint16(8, entries.length, true);
  ev.setUint16(10, entries.length, true);
  ev.setUint32(12, centralSize, true);
  ev.setUint32(16, offset, true);
  ev.setUint16(20, 0, true);

  const totalSize = offset + centralSize + eocd.length;
  const output = new Uint8Array(totalSize);
  let cursor = 0;
  for (const part of localParts) {
    output.set(part, cursor);
    cursor += part.length;
  }
  for (const part of centralParts) {
    output.set(part, cursor);
    cursor += part.length;
  }
  output.set(eocd, cursor);
  return output;
}

/**
 * Builds a valid OOXML `.xlsx` workbook buffer with zero external dependencies.
 */
export function buildXlsxBytes(sheets: ExcelSheetInput[]): Uint8Array {
  const safeSheets = sheets.map((s, idx) => ({
    ...s,
    safeName: (s.name || `Sheet${idx + 1}`).replace(/[\\/?*\[\]:]/g, '').slice(0, 31) || `Sheet${idx + 1}`,
  }));

  const contentTypesXml =
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
    '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
    '<Default Extension="xml" ContentType="application/xml"/>' +
    '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>' +
    '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>' +
    safeSheets
      .map(
        (_, i) =>
          `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`
      )
      .join('') +
    '</Types>';

  const rootRelsXml =
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
    '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>' +
    '</Relationships>';

  const workbookXml =
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">' +
    '<sheets>' +
    safeSheets
      .map((s, i) => `<sheet name="${escapeXml(s.safeName)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`)
      .join('') +
    '</sheets>' +
    '</workbook>';

  const workbookRelsXml =
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
    safeSheets
      .map(
        (_, i) =>
          `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`
      )
      .join('') +
    `<Relationship Id="rId${safeSheets.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>` +
    '</Relationships>';

  const stylesXml =
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
    '<fonts count="2">' +
    '<font><sz val="11"/><name val="Calibri"/></font>' +
    '<font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font>' +
    '</fonts>' +
    '<fills count="3">' +
    '<fill><patternFill patternType="none"/></fill>' +
    '<fill><patternFill patternType="gray125"/></fill>' +
    '<fill><patternFill patternType="solid"><fgColor rgb="FF0F5132"/></patternFill></fill>' +
    '</fills>' +
    '<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>' +
    '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>' +
    '<cellXfs count="2">' +
    '<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>' +
    '<xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/>' +
    '</cellXfs>' +
    '</styleSheet>';

  const entries: { path: string; content: string }[] = [
    { path: '[Content_Types].xml', content: contentTypesXml },
    { path: '_rels/.rels', content: rootRelsXml },
    { path: 'xl/workbook.xml', content: workbookXml },
    { path: 'xl/_rels/workbook.xml.rels', content: workbookRelsXml },
    { path: 'xl/styles.xml', content: stylesXml },
    ...safeSheets.map((s, i) => ({
      path: `xl/worksheets/sheet${i + 1}.xml`,
      content: buildWorksheetXml(s),
    })),
  ];

  return buildZipStore(entries);
}

function formatDateCell(iso?: string): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
}

export function buildPatientExcelSheets(
  patients: Patient[],
  visits: Visit[],
  doctors: Doctor[]
): ExcelSheetInput[] {
  const visitsByPatient = new Map<string, Visit[]>();
  for (const v of visits) {
    const arr = visitsByPatient.get(v.patient_id) || [];
    arr.push(v);
    visitsByPatient.set(v.patient_id, arr);
  }

  const patientMap = new Map<string, Patient>();
  patients.forEach((p) => patientMap.set(p.id, p));

  const doctorMap = new Map<string, Doctor>();
  doctors.forEach((d) => {
    doctorMap.set(d.id, d);
    if (d.user_id) doctorMap.set(d.user_id, d);
  });

  const sortedPatients = [...patients].sort(
    (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
  );

  const directoryRows = sortedPatients.map((p) => {
    const pVisits = (visitsByPatient.get(p.id) || []).sort(
      (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
    );
    const latest = pVisits[0];
    return [
      p.uhid,
      p.name,
      p.age,
      p.gender || '',
      p.phone,
      p.blood_group || '',
      p.has_bp ? 'Yes' : 'No',
      p.has_sugar ? 'Yes' : 'No',
      p.other_conditions || '',
      pVisits.length,
      latest ? formatDateCell(latest.created_at) : '',
      latest?.follow_up_date ? formatDateCell(latest.follow_up_date) : '',
      formatDateCell(p.created_at),
    ];
  });

  const todayQueueRows = visits
    .filter((v) => isTodayOrWithin24Hours(v.created_at))
    .sort((a, b) => a.token_number - b.token_number)
    .map((v) => {
      const p = patientMap.get(v.patient_id);
      const d = doctorMap.get(v.doctor_id);
      return [
        v.token_number,
        v.visit_number,
        p?.name || 'Unknown Patient',
        p?.uhid || '',
        p?.age ?? '',
        p?.gender || '',
        p?.phone || '',
        v.status,
        d?.full_name || 'Dr. Pruthvesh R.',
        v.follow_up_date ? formatDateCell(v.follow_up_date) : '',
        new Date(v.created_at).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }),
      ];
    });

  return [
    {
      name: 'Registered Patients',
      headers: [
        'UHID',
        'Patient Name',
        'Age',
        'Sex / Gender',
        'Mobile Phone',
        'Blood Group',
        'BP',
        'Sugar / Diabetes',
        'Other Conditions',
        'Total Visits',
        'Last Visit Date',
        'Follow-up Date',
        'Registered On',
      ],
      rows: directoryRows,
    },
    {
      name: 'Today OPD Queue',
      headers: [
        'Token #',
        'Visit Number',
        'Patient Name',
        'UHID',
        'Age',
        'Sex / Gender',
        'Mobile Phone',
        'Status',
        'Doctor',
        'Follow-up Date',
        'Check-in Time',
      ],
      rows: todayQueueRows,
    },
  ];
}

export function downloadPatientsExcel(
  patients: Patient[],
  visits: Visit[],
  doctors: Doctor[]
): { patientCount: number; filename: string } {
  const sheets = buildPatientExcelSheets(patients, visits, doctors);
  const bytes = buildXlsxBytes(sheets);
  const arrayBuffer = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
  const blob = new Blob([arrayBuffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const dateStamp = new Date().toISOString().split('T')[0];
  const filename = `radhakrishna-patients-${dateStamp}.xlsx`;

  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);

  return { patientCount: patients.length, filename };
}
