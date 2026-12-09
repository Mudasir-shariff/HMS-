import { describe, it, expect, beforeEach } from 'vitest';
import {
  CATEGORY_CONFIG,
  createCustomMedicationItem,
  createMedicationFromProduct,
} from '../src/lib/prescriptions/category-config';
import { searchFormulary, VERIFIED_FORMULARY } from '../src/lib/prescriptions/formulary';
import { validatePrescriptionClinical } from '../src/lib/prescriptions/validation';
import {
  convertDbItemToStructured,
  formatFrequencyAndTiming,
  formatStructuredMedicationRow,
} from '../src/lib/prescriptions/formatting';
import { renderPrescriptionPrintHtml } from '../src/lib/prescriptions/pdf-html';
import {
  cancelFinalisedPrescription,
  deleteFormularyMedicine,
  getPrescriptionById,
  listCustomFormularyMedicines,
  saveFormularyMedicine,
  SavePrescriptionSchema,
  savePrescriptionOnServer,
  type AuthenticatedStaff,
} from '../src/lib/prescriptions/server';
import {
  CLINIC_DOSAGE_FORM_CATEGORIES,
  DOSAGE_FORM_CATEGORIES,
  type StructuredMedicationItem,
  type StructuredPrescriptionPayload,
} from '../src/lib/prescriptions/types';

const SYNTHETIC_DOCTOR: AuthenticatedStaff = {
  userId: '20000000-0000-4000-a000-000000000002',
  role: 'doctor',
  displayName: 'Dr. Synthetic Tester',
};

const SYNTHETIC_UNAUTHORIZED_STAFF: AuthenticatedStaff = {
  userId: '10000000-0000-4000-a000-000000000001',
  role: 'receptionist' as any,
  displayName: 'Removed Non-Doctor Desk',
};

function makeBasePayload(
  items: StructuredMedicationItem[],
  overrides: Partial<StructuredPrescriptionPayload> = {}
): StructuredPrescriptionPayload {
  return {
    visitId: '11111111-1111-4111-a111-111111111111',
    patientId: '22222222-2222-4222-a222-222222222222',
    doctorId: SYNTHETIC_DOCTOR.userId,
    status: 'finalised',
    diagnosisType: 'provisional',
    allergyStatus: 'no_known_allergies',
    allergies: [],
    items,
    labTests: [],
    doctorSnapshot: {
      id: SYNTHETIC_DOCTOR.userId,
      fullName: 'Dr. Pruthvesh R.',
      qualification: 'M.B.B.S, M.S. (Ortho)',
      regNumber: 'KMC No.: 76483',
    },
    patientSnapshot: {
      id: '22222222-2222-4222-a222-222222222222',
      uhid: 'TEST-0001',
      name: 'Synthetic Patient',
      age: 40,
      gender: 'Female',
    },
    ...overrides,
  };
}

describe('Prescription Engine V2 — 19-Category Dynamic Model & Clinical Validation', () => {
  beforeEach(() => {
    delete process.env.NEXT_PUBLIC_SUPABASE_URL;
    delete process.env.SUPABASE_SECRET_KEY;
    delete process.env.SUPABASE_SERVICE_ROLE_KEY;
  });

  it('supports all 19 dosage form categories declaratively and never invents doses on product selection', () => {
    expect(DOSAGE_FORM_CATEGORIES).toHaveLength(19);
    for (const cat of DOSAGE_FORM_CATEGORIES) {
      expect(CATEGORY_CONFIG[cat]).toBeDefined();
      expect(CATEGORY_CONFIG[cat].allowedRoutes.length).toBeGreaterThan(0);
    }

    const paracetamol = VERIFIED_FORMULARY.find((p) => p.id === 'med-1')!;
    const item = createMedicationFromProduct(paracetamol);
    expect(item.prescribedDose).toBe('');
    expect(item.morning).toBe(false);
    expect(item.afternoon).toBe(false);
    expect(item.night).toBe(false);
    expect(item.durationValue).toBeUndefined();
    expect(item.foodRelation).toBe('');
    expect(item.route).toBe('Oral');
  });

  it('validates tablet prescription with explicitly selected instructions cleanly', () => {
    const prod = VERIFIED_FORMULARY.find((p) => p.id === 'med-1')!;
    const tab = createMedicationFromProduct(prod);
    tab.prescribedDose = '1';
    tab.doseUnit = 'tablet';
    tab.morning = true;
    tab.night = true;
    tab.foodRelation = 'after_food';
    tab.durationValue = 5;
    tab.durationUnit = 'days';

    const res = validatePrescriptionClinical(makeBasePayload([tab]));
    expect(res.validForFinalise).toBe(true);
    expect(res.errors).toHaveLength(0);

    const row = formatStructuredMedicationRow(tab);
    expect(row.prescribedDose).toBe('1 tablet');
    expect(row.frequencyAndTiming).toBe('Morning & Night · After food');
    expect(row.duration).toBe('5 Days');
  });

  it('keeps inhalers free of food timing and rejects incompatible food instructions', () => {
    const inhalerProd = VERIFIED_FORMULARY.find((p) => p.dosageForm === 'inhaler')!;
    const inh = createMedicationFromProduct(inhalerProd);
    expect(inh.foodRelation).toBe('not_applicable');

    inh.prescribedDose = '2';
    inh.doseUnit = 'puffs';
    inh.route = 'Oral Inhalation via Spacer';
    inh.frequencyType = 'as_needed';
    inh.prnIndication = 'Wheezing / shortness of breath';
    inh.prnMaxDaily = '8 puffs/day';
    inh.durationValue = 30;
    inh.durationUnit = 'days';

    const validRes = validatePrescriptionClinical(makeBasePayload([inh]));
    expect(validRes.validForFinalise).toBe(true);
    const formatted = formatStructuredMedicationRow(inh);
    expect(formatted.frequencyAndTiming).not.toMatch(/food/i);

    // Inject invalid food relation
    inh.foodRelation = 'after_food';
    const invalidRes = validatePrescriptionClinical(makeBasePayload([inh]));
    expect(invalidRes.validForFinalise).toBe(false);
    expect(invalidRes.errors.some((e) => e.code === 'INCOMPATIBLE_FOOD_TIMING')).toBe(true);
  });

  it('requires explicit unambiguous route on injections and rejects ambiguous IV / IM or oral route', () => {
    const ceftriaxone = VERIFIED_FORMULARY.find((p) => p.id === 'med-13')!;
    const inj = createMedicationFromProduct(ceftriaxone);
    expect(inj.route).toBe(''); // Multiple allowed routes -> must explicitly select!

    inj.prescribedDose = '1';
    inj.doseUnit = 'g';
    inj.frequencyType = 'single_dose';
    inj.durationUnit = 'single_dose';
    inj.durationValue = 1;

    // Missing route -> blocking error
    const missingRoute = validatePrescriptionClinical(makeBasePayload([inj]));
    expect(missingRoute.validForFinalise).toBe(false);
    expect(missingRoute.errors.some((e) => e.code === 'MISSING_ROUTE')).toBe(true);

    // Ambiguous "IV / IM" -> blocking error
    inj.route = 'IV / IM';
    const ambiguousRoute = validatePrescriptionClinical(makeBasePayload([inj]));
    expect(ambiguousRoute.validForFinalise).toBe(false);
    expect(ambiguousRoute.errors.some((e) => e.code === 'AMBIGUOUS_ROUTE')).toBe(true);

    // Incompatible Oral route on injection -> blocking error
    inj.route = 'Oral';
    const incompatibleRoute = validatePrescriptionClinical(makeBasePayload([inj]));
    expect(incompatibleRoute.validForFinalise).toBe(false);
    expect(incompatibleRoute.errors.some((e) => e.code === 'INCOMPATIBLE_ROUTE')).toBe(true);

    // Explicit valid route -> passes
    inj.route = 'IV (Intravenous Bolus)';
    const okRes = validatePrescriptionClinical(makeBasePayload([inj]));
    expect(okRes.validForFinalise).toBe(true);
  });

  it('validates syrup liquid units, eye drop laterality, and topical application site', () => {
    const syrupProd = VERIFIED_FORMULARY.find((p) => p.dosageForm === 'syrup')!;
    const syrup = createMedicationFromProduct(syrupProd);
    syrup.prescribedDose = '5';
    syrup.doseUnit = 'tablet'; // invalid unit for syrup
    syrup.route = 'Oral';
    syrup.morning = true;
    syrup.foodRelation = 'after_food';
    syrup.durationValue = 5;

    const syrupBad = validatePrescriptionClinical(makeBasePayload([syrup]));
    expect(syrupBad.errors.some((e) => e.code === 'INVALID_DOSE_UNIT')).toBe(true);
    syrup.doseUnit = 'ml';

    const eye = createCustomMedicationItem('Moxifloxacin 0.5% Eye Drops', 'eye_drops');
    eye.prescribedDose = '1';
    eye.doseUnit = 'drops';
    eye.frequencyType = 'interval';
    eye.intervalHours = 6;
    eye.durationValue = 7;

    const eyeMissingLat = validatePrescriptionClinical(makeBasePayload([eye]));
    expect(eyeMissingLat.errors.some((e) => e.code === 'MISSING_LATERALITY')).toBe(true);
    eye.laterality = 'left';

    const cream = createCustomMedicationItem('Topical Cream', 'cream');
    cream.morning = true;
    cream.night = true;
    cream.durationValue = 7;

    const creamMissingSite = validatePrescriptionClinical(makeBasePayload([cream]));
    expect(creamMissingSite.errors.some((e) => e.code === 'MISSING_APPLICATION_SITE')).toBe(true);
    cream.applicationSite = 'Right knee joint laterally';

    const allValid = validatePrescriptionClinical(makeBasePayload([syrup, eye, cream]));
    expect(allValid.validForFinalise).toBe(true);
  });

  it('detects duplicate medications, duplicate active ingredients, and contradictory schedules', () => {
    const p1 = createMedicationFromProduct(VERIFIED_FORMULARY.find((p) => p.id === 'med-1')!);
    p1.prescribedDose = '1';
    p1.morning = true;
    p1.foodRelation = 'after_food';
    p1.durationValue = 3;

    const p2 = createMedicationFromProduct(VERIFIED_FORMULARY.find((p) => p.id === 'med-1')!);
    p2.prescribedDose = '1';
    p2.frequencyType = 'single_dose';
    p2.foodRelation = 'after_food';
    p2.durationUnit = 'days';
    p2.durationValue = 5; // Contradictory with single_dose!

    const res = validatePrescriptionClinical(makeBasePayload([p1, p2]));
    expect(res.errors.some((e) => e.code === 'CONTRADICTORY_SCHEDULE')).toBe(true);
    expect(res.warnings.some((w) => w.code === 'DUPLICATE_MEDICINE')).toBe(true);
    expect(res.warnings.some((w) => w.code.startsWith('DUPLICATE_INGREDIENT_PARACETAMOL'))).toBe(true);
  });

  it('triggers allergy alert and blocks finalisation without documented override reason', async () => {
    const diclo = createMedicationFromProduct(VERIFIED_FORMULARY.find((p) => p.id === 'med-15')!);
    diclo.prescribedDose = '75';
    diclo.doseUnit = 'mg';
    diclo.route = 'IM (Intramuscular)';
    diclo.frequencyType = 'single_dose';
    diclo.durationUnit = 'single_dose';
    diclo.durationValue = 1;

    const payload = makeBasePayload([diclo], {
      allergyStatus: 'documented',
      allergies: [
        {
          id: 'all-1',
          patient_id: '22222222-2222-4222-a222-222222222222',
          allergen_name: 'Diclofenac',
          reaction: 'Urticaria',
          severity: 'severe',
          status: 'active',
          created_at: new Date().toISOString(),
        },
      ],
    });

    const validation = validatePrescriptionClinical(payload);
    expect(validation.warnings.some((w) => w.code === 'ALLERGY_MATCH')).toBe(true);

    // Server refuses finalisation without documented override reason
    await expect(savePrescriptionOnServer(payload, SYNTHETIC_DOCTOR)).rejects.toThrow(/override/i);

    // With documented override reason, server accepts
    payload.clinicalWarningsAcknowledged = [
      {
        code: 'ALLERGY_MATCH',
        message: 'Allergy warning reviewed',
        overrideReason: 'Prior reaction unconfirmed mild GI intolerance; patient consented under observation',
        acknowledgedAt: new Date().toISOString(),
      },
    ];
    const saved = await savePrescriptionOnServer(payload, SYNTHETIC_DOCTOR);
    expect(saved.status).toBe('finalised');
    expect(saved.rxNumber).toMatch(/^RX-\d{8}-\d{4}$/);
  });

  it('enforces doctor-only authorization, immutability, revision amendments, and idempotency deduplication', async () => {
    const item = createCustomMedicationItem('Custom Vitamin D3 60000 IU Sachet', 'sachet');
    item.prescribedDose = '1';
    item.doseUnit = 'sachet';
    item.frequencyType = 'custom';
    item.customFrequencyText = 'Once weekly on Sundays';
    item.foodRelation = 'after_food';
    item.preparationInstructions = 'Dissolve in milk or water';
    item.durationValue = 8;
    item.durationUnit = 'weeks';

    const idempotencyKey = `idem-${Date.now()}`;
    const payload = makeBasePayload([item], {
      id: '33333333-3333-4333-a333-333333333333',
      idempotencyKey,
    });

    // Non-doctor staff blocked with FORBIDDEN
    await expect(savePrescriptionOnServer(payload, SYNTHETIC_UNAUTHORIZED_STAFF)).rejects.toThrow(/FORBIDDEN/);

    // Doctor finalises
    const first = await savePrescriptionOnServer(payload, SYNTHETIC_DOCTOR);
    expect(first.deduplicated).toBeFalsy();

    // Duplicate retry with same idempotencyKey returns existing without creating second Rx
    const dupRetry = await savePrescriptionOnServer(payload, SYNTHETIC_DOCTOR);
    expect(dupRetry.deduplicated).toBe(true);
    expect(dupRetry.rxNumber).toBe(first.rxNumber);

    // Direct overwrite of finalised Rx blocked
    await expect(
      savePrescriptionOnServer({ ...payload, idempotencyKey: 'new-key', diagnosis: 'Changed silently' }, SYNTHETIC_DOCTOR)
    ).rejects.toThrow(/IMMUTABLE/);

    // Traceable amendment succeeds with reason
    const amended = await savePrescriptionOnServer(
      {
        ...payload,
        idempotencyKey: 'amend-key',
        status: 'amended',
        amendmentReason: 'Extended duration to 12 weeks',
      },
      SYNTHETIC_DOCTOR
    );
    expect(amended.status).toBe('amended');

    // Cancellation records revision
    await cancelFinalisedPrescription(first.prescription.id, 'Duplicate visit entry', SYNTHETIC_DOCTOR);
    const history = await getPrescriptionById(first.prescription.id);
    expect(history.prescription?.status).toBe('cancelled');
    expect(history.revisions.length).toBeGreaterThanOrEqual(3);
  });

  it('renders clean multi-page printable HTML without placeholders, undefined, null, or 1-0-1', async () => {
    const longItems: StructuredMedicationItem[] = Array.from({ length: 14 }).map((_, i) => {
      const m = createCustomMedicationItem(
        `Very Long Synthetic Combination Medication Name ${i + 1} Extended-Release Formulation`,
        'tablet',
        i
      );
      m.prescribedDose = '1';
      m.doseUnit = 'tablet';
      m.route = 'Oral';
      m.morning = true;
      m.night = true;
      m.foodRelation = 'after_food';
      m.durationValue = 10;
      m.durationUnit = 'days';
      m.specialInstructions = 'Swallow whole with adequate fluids.';
      return m;
    });

    const saved = await savePrescriptionOnServer(
      makeBasePayload(longItems, {
        id: '44444444-4444-4444-a444-444444444444',
        diagnosis: '',
        advice: '',
      }),
      SYNTHETIC_DOCTOR
    );

    const html = renderPrescriptionPrintHtml(saved.prescription, { paperSize: 'A4' });
    expect(html).toContain('<thead>');
    expect(html).toContain('display: table-header-group');
    expect(html).toContain('min-height: 277mm');
    expect(html).toContain('class="hospital-logo"');
    expect(html).toContain('border: none !important; outline: none !important; box-shadow: none !important;');
    expect(html).toContain('Morning &amp; Night · After food');
    expect(html).not.toContain('1-0-1');
    expect(html).not.toContain('opti-x');
    expect(html).not.toContain('warm water');
    expect(html).not.toContain('Clinical evaluation &amp; symptomatic management');
    expect(html).not.toContain('undefined');
  });

  it('migrates legacy prescription items safely without fabricating missing route or dose', () => {
    const legacy = convertDbItemToStructured({
      id: 'leg-1',
      drug_name: 'Inj. Legacy Drug 50mg',
      dose_morning: true,
      dose_afternoon: false,
      dose_night: false,
      dose_relation: 'after_food',
      num_days: 1,
      item_type: 'injection',
    });

    expect(legacy.dosageForm).toBe('injection');
    expect(legacy.route).toBe(''); // Never guessed!
    expect(legacy.prescribedDose).toBe(''); // Never fabricated!
    expect(legacy.foodRelation).toBe('not_applicable');

    const legacyInhaler = convertDbItemToStructured({
      id: 'leg-inh-1',
      drug_name: 'Salbutamol Inhaler (Asthalin 100mcg)',
      dose_morning: true,
      dose_afternoon: false,
      dose_night: true,
      dose_relation: 'after_food',
      num_days: 5,
      quantity: 1,
      item_type: 'other',
    });
    expect(legacyInhaler.dosageForm).toBe('inhaler');
    expect(legacyInhaler.foodRelation).toBe('not_applicable');
    const inhRow = formatStructuredMedicationRow(legacyInhaler);
    expect(inhRow.frequencyAndTiming).toBe('Morning & Night');
    expect(inhRow.routeAndInstructions).toBe('Dispense: 1 inhaler');
    expect(searchFormulary('Aceclofenac', 'tablet').length).toBeGreaterThan(0);
  });

  it('keeps formulary strictly at original 120 medicines, preserves bottle volumes, and avoids ambiguous IV / IM routes', () => {
    expect(VERIFIED_FORMULARY).toHaveLength(120);
    const activeForms = Array.from(new Set(VERIFIED_FORMULARY.map((p) => p.dosageForm)));
    expect(activeForms.sort()).toEqual(['capsule', 'inhaler', 'injection', 'sachet', 'syrup', 'tablet']);
    expect(CLINIC_DOSAGE_FORM_CATEGORIES).toEqual([
      'tablet',
      'capsule',
      'syrup',
      'injection',
      'inhaler',
      'sachet',
      'other',
    ]);
    const syrups = searchFormulary('Becosules', 'syrup');
    expect(syrups.length).toBeGreaterThan(0);
    expect(syrups[0].volumeValue).toBe('100');
    expect(syrups[0].volumeUnit).toBe('ml');
    expect(syrups[0].strengthUnit).not.toBe('ml');

    const ketorolac = searchFormulary('Ketorolac', 'tablet')[0];
    expect(ketorolac.allowedRoutes).toContain('Dispersible (Oral)');

    for (const product of searchFormulary('', 'all')) {
      for (const r of product.allowedRoutes) {
        expect(r).not.toMatch(/iv\s*\/\s*im/i);
      }
    }
  });

  it('formats all Morning / Afternoon / Evening / Night timing combinations without restriction', () => {
    const product = searchFormulary('Paracetamol', 'tablet')[0];
    const base = {
      ...createMedicationFromProduct(product, 0),
      prescribedDose: '1',
      doseUnit: 'tablet',
      route: 'Oral',
      foodRelation: 'after_food' as const,
      durationValue: 5,
    };

    expect(formatFrequencyAndTiming({ ...base, morning: true, afternoon: false, evening: false, night: false })).toBe('Morning only · After food');
    expect(formatFrequencyAndTiming({ ...base, morning: false, afternoon: true, evening: false, night: false })).toBe('Afternoon only · After food');
    expect(formatFrequencyAndTiming({ ...base, morning: false, afternoon: false, evening: true, night: false })).toBe('Evening only · After food');
    expect(formatFrequencyAndTiming({ ...base, morning: false, afternoon: false, evening: false, night: true })).toBe('Night only · After food');
    expect(formatFrequencyAndTiming({ ...base, morning: true, afternoon: true, evening: false, night: false })).toBe('Morning & Afternoon · After food');
    expect(formatFrequencyAndTiming({ ...base, morning: true, afternoon: false, evening: true, night: false })).toBe('Morning & Evening · After food');
    expect(formatFrequencyAndTiming({ ...base, morning: false, afternoon: true, evening: false, night: true })).toBe('Afternoon & Night · After food');
    expect(formatFrequencyAndTiming({ ...base, morning: true, afternoon: true, evening: false, night: true })).toBe('Morning, Afternoon & Night · After food');
    expect(formatFrequencyAndTiming({ ...base, morning: true, afternoon: true, evening: true, night: true })).toBe('Morning, Afternoon, Evening & Night · After food');
  });

  it('allows finalising prescriptions without prescribedDose and omits the dose column in print HTML', async () => {
    const product = searchFormulary('Paracetamol', 'tablet')[0];
    const tab = {
      ...createMedicationFromProduct(product, 0),
      prescribedDose: '',
      morning: true,
      night: true,
      foodRelation: 'after_food' as const,
      durationValue: 3,
    };

    const payload = makeBasePayload([tab]);
    const valRes = validatePrescriptionClinical(payload);
    expect(valRes.validForFinalise).toBe(true);
    expect(valRes.errors).toHaveLength(0);

    const saved = await savePrescriptionOnServer(payload, SYNTHETIC_DOCTOR);
    const htmlWithoutDose = renderPrescriptionPrintHtml(saved.prescription, { paperSize: 'A4' });
    expect(htmlWithoutDose).not.toContain('Prescribed Dose');
    expect(htmlWithoutDose).not.toContain('As directed');

    const withDosePayload = makeBasePayload([{ ...tab, prescribedDose: '1', doseUnit: 'tablet' }]);
    const savedWithDose = await savePrescriptionOnServer(withDosePayload, SYNTHETIC_DOCTOR);
    const htmlWithDose = renderPrescriptionPrintHtml(savedWithDose.prescription, { paperSize: 'A4' });
    expect(htmlWithDose).toContain('Prescribed Dose');
  });

  it('saves, deduplicates, searches, and deletes permanent custom catalog medicines with role guards', async () => {
    await expect(
      saveFormularyMedicine(
        { displayName: 'Tab. Montair LC 10mg', dosageForm: 'tablet' },
        SYNTHETIC_UNAUTHORIZED_STAFF
      )
    ).rejects.toThrow(/FORBIDDEN/);

    const first = await saveFormularyMedicine(
      {
        displayName: 'Tab. Montair LC 10mg',
        dosageForm: 'tablet',
        genericName: 'Montelukast + Levocetirizine',
      },
      SYNTHETIC_DOCTOR
    );
    expect(first.alreadyExisted).toBe(false);
    expect(first.medicine.isCustomDb).toBe(true);
    expect(first.medicine.dosageForm).toBe('tablet');

    const duplicate = await saveFormularyMedicine(
      { displayName: 'Tab. Montair LC 10mg', dosageForm: 'tablet' },
      SYNTHETIC_DOCTOR
    );
    expect(duplicate.alreadyExisted).toBe(true);
    expect(duplicate.medicine.id).toBe(first.medicine.id);

    const savedList = await listCustomFormularyMedicines();
    expect(savedList.some((m) => m.id === first.medicine.id)).toBe(true);

    const searchHits = searchFormulary('Montair', 'tablet', '', savedList);
    expect(searchHits.some((m) => m.id === first.medicine.id)).toBe(true);

    await deleteFormularyMedicine(first.medicine.id, SYNTHETIC_DOCTOR);
    const afterDelete = await listCustomFormularyMedicines();
    expect(afterDelete.some((m) => m.id === first.medicine.id)).toBe(false);
  });

  it('omits mobile and token from prescription HTML while keeping Date and enlarged diagnosis text', async () => {
    const product = searchFormulary('Paracetamol', 'tablet')[0];
    const tab = {
      ...createMedicationFromProduct(product, 0),
      prescribedDose: '',
      morning: true,
      foodRelation: 'after_food' as const,
      durationValue: 3,
    };
    const payload = makeBasePayload([tab], {
      diagnosis: 'Acute Lumbar Strain',
    });
    const saved = await savePrescriptionOnServer(payload, SYNTHETIC_DOCTOR);
    const html = renderPrescriptionPrintHtml(saved.prescription, {
      paperSize: 'A4',
      tokenNumber: 12,
      hospitalAddress: '123, Healthcare Road, Bengaluru, Karnataka 560001',
      hospitalPhone: '080-23456789',
      hospitalEmail: 'contact@radhakrishnahospital.com',
      hospitalSubtitle: 'MULTISPECIALITY CARE',
    });

    expect(html).not.toContain('Mobile:');
    expect(html).not.toContain('Token No.:');
    expect(html).not.toContain('Healthcare Road');
    expect(html).not.toContain('Bengaluru');
    expect(html).not.toContain('560001');
    expect(html).not.toContain('080-23456789');
    expect(html).not.toContain('contact@radhakrishnahospital.com');
    expect(html).toContain('Date:');
    expect(html).toContain('class="diagnosis-text"');
    expect(html).toContain('font-size: 12.5pt');
    expect(html).toContain('Acute Lumbar Strain');
    expect(html).toContain('Ward No 10, N.R. Extension, Behind Municipal Park, Near Sri Rama Mandira, CHINTAMANI');
    expect(html).toContain('radhakrishnahospital9@gmail.com');
    expect(html).toContain('Ph : 8618543336');
    expect(html).toContain('24 X 7 MATERNITY &amp; EMERGENCY TRAUMA CARE');
    expect(html).toContain('YESHASVINI SCHEME AVAILABLE');
    expect(html).toContain('Scan for Location');
    expect(html).toContain('class="hospital-logo"');
    expect(html).toContain('data:image/png;base64,');
  });

  it('accepts null values from nullable database columns without throwing Zod expected string received null errors', () => {
    const product = searchFormulary('Paracetamol', 'tablet')[0];
    const tab = createMedicationFromProduct(product, 0);
    tab.morning = true;
    tab.foodRelation = 'after_food';
    tab.durationValue = 3;

    const dbNullPayload = {
      ...makeBasePayload([tab]),
      rxNumber: null,
      diagnosis: null,
      advice: null,
      followUpDate: null,
      vitals: { bp: null, pulse: null },
      doctorSnapshot: {
        id: SYNTHETIC_DOCTOR.userId,
        fullName: SYNTHETIC_DOCTOR.displayName,
        qualification: null,
        specialization: null,
        regNumber: null,
        consultationRoom: null,
        phone: null,
      },
      patientSnapshot: {
        id: 'patient-1',
        uhid: 'H-1001',
        name: 'Patient Zero',
        age: 35,
        gender: null,
        phone: null,
        bloodGroup: null,
      },
      items: [
        {
          ...tab,
          brandName: null,
          prescribedDose: null,
          specialInstructions: null,
        },
      ],
    };

    const parsed = SavePrescriptionSchema.safeParse(dbNullPayload);
    expect(parsed.success).toBe(true);
  });
});
