import { describe, it, expect } from 'vitest';
import {
  formatDosageTimingWords,
  formatDurationLabel,
  formatFoodOrRouteLabel,
  formatPrescriptionUnit,
  encodeCustomUnitWithRoute,
  decodeCustomUnitAndRoute,
  inferInjectionRoute,
} from '../src/lib/utils/prescription-format';
import { calculateSmartQuantity } from '../src/lib/utils/quantity';
import { buildPatientExcelSheets, buildXlsxBytes } from '../src/lib/utils/excel-export';
import type { Doctor, Patient, Visit } from '../src/lib/types/database';

describe('Prescription Formatting (Readable Words & Parenteral Injection Rules)', () => {
  it('formats oral dosages as Morning / Afternoon / Night words instead of 1-0-1', () => {
    expect(formatDosageTimingWords(true, false, true, 'tablet', 5)).toBe('Morning & Night');
    expect(formatDosageTimingWords(true, true, true, 'tablet', 5)).toBe('Morning, Afternoon & Night');
    expect(formatDosageTimingWords(true, true, false, 'capsule', 5)).toBe('Morning & Afternoon');
    expect(formatDosageTimingWords(false, false, true, 'tablet', 5)).toBe('Night Only');
    expect(formatDosageTimingWords(false, false, false, 'tablet', 5)).toBe('As Needed (SOS)');
  });

  it('formats injections as STAT or BD/TDS with parenteral route instead of food relation', () => {
    expect(formatDosageTimingWords(true, false, false, 'injection', 1)).toBe('STAT (Single Dose)');
    expect(formatDosageTimingWords(true, false, true, 'injection', 3)).toBe('Morning & Night');
    expect(formatDurationLabel(1, 'injection', true, false, false)).toBe('Single Dose (STAT)');
    expect(formatDurationLabel(3, 'injection', true, false, true)).toBe('3 Days');

    expect(
      formatFoodOrRouteLabel('injection', 'after_food', 'Inj. Diclofenac 2 Ampoules (150mg) in 100ml NS')
    ).toBe('Route: Slow IV Infusion');
    expect(formatFoodOrRouteLabel('injection', 'after_food', 'Inj. Ketorolac 30mg IM')).toBe('Route: IM');
    expect(formatFoodOrRouteLabel('tablet', 'before_food', 'Omeprazole 40mg')).toBe('Before Food');
  });

  it('encodes/decodes injection route and derives proper vial/ampoule/infusion units', () => {
    const encoded = encodeCustomUnitWithRoute('ampoule', 'IM');
    expect(encoded).toBe('ampoule|IM');
    expect(decodeCustomUnitAndRoute(encoded)).toEqual({ unit: 'ampoule', route: 'IM' });
    expect(inferInjectionRoute('Custom Inj', encoded)).toBe('IM');
    expect(formatPrescriptionUnit('injection', 'Inj. Ketorolac 30mg IM', encoded)).toBe('1 Ampoule');
    expect(
      formatPrescriptionUnit('injection', 'Inj. Diclofenac 2 Ampoules (150mg) in 100ml NS')
    ).toBe('1 Infusion');
  });

  it('calculates STAT single-dose injection quantity as 1', () => {
    expect(calculateSmartQuantity('injection', true, false, false, 1)).toBe(1);
    expect(calculateSmartQuantity('injection', true, false, true, 3)).toBe(6);
  });
});

describe('Receptionist Patient Excel (.xlsx) Export', () => {
  const patients: Patient[] = [
    {
      id: 'p1',
      uhid: 'RK-0001',
      name: '=HYPERLINK("http://evil")',
      age: 42,
      gender: 'Female',
      phone: '9876543210',
      blood_group: 'O+',
      has_bp: true,
      has_sugar: false,
      other_conditions: 'Knee OA',
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    },
  ];
  const visits: Visit[] = [
    {
      id: 'v1',
      visit_number: 'OPD-01',
      patient_id: 'p1',
      doctor_id: '20000000-0000-4000-a000-000000000002',
      token_number: 1,
      status: 'waiting',
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    },
  ];
  const doctors: Doctor[] = [
    {
      id: '20000000-0000-4000-a000-000000000002',
      user_id: '20000000-0000-4000-a000-000000000002',
      full_name: 'Dr. Pruthvesh R.',
      is_available: true,
      created_at: new Date().toISOString(),
    },
  ];

  it('builds Registered Patients and Today OPD Queue worksheets and valid OOXML .xlsx zip bytes', () => {
    const sheets = buildPatientExcelSheets(patients, visits, doctors);
    expect(sheets).toHaveLength(2);
    expect(sheets[0].name).toBe('Registered Patients');
    expect(sheets[0].rows[0]).toContain('Female');
    expect(sheets[1].name).toBe('Today OPD Queue');
    expect(sheets[1].rows[0]).toContain('Dr. Pruthvesh R.');

    const bytes = buildXlsxBytes(sheets);
    // Valid ZIP local file header signature PK\x03\x04
    expect(bytes[0]).toBe(0x50);
    expect(bytes[1]).toBe(0x4b);
    expect(bytes[2]).toBe(0x03);
    expect(bytes[3]).toBe(0x04);

    const text = new TextDecoder().decode(bytes);
    expect(text).toContain('xl/workbook.xml');
    expect(text).toContain('xl/worksheets/sheet1.xml');
    // Formula injection neutralized with leading apostrophe (XML-escaped)
    expect(text).toContain('&apos;=HYPERLINK');
  });
});
