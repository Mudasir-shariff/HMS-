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
