import { getCategoryConfig } from './category-config';
import {
  DOSAGE_FORM_CATEGORIES,
  DURATION_UNITS,
  FREQUENCY_TYPES,
  type AllergyStatus,
  type DosageFormCategory,
  type LateralityOption,
  type PatientAllergyRecord,
  type StructuredFoodRelation,
  type StructuredMedicationItem,
} from './types';

function inferLegacyCategory(row: any): DosageFormCategory {
  if (DOSAGE_FORM_CATEGORIES.includes(row.dosage_form)) {
    return row.dosage_form;
  }
  const name = String(row.drug_name || row.generic_name || '').toLowerCase();
  if (row.item_type === 'other' || !row.item_type) {
    if (/\b(inhaler|rotacap|mdi)\b/.test(name)) return 'inhaler';
    if (/\b(sachet|ors)\b/.test(name)) return 'sachet';
    if (/\b(nebul|respule)\b/.test(name)) return 'nebulisation';
    if (/eye\s*drop/.test(name)) return 'eye_drops';
    if (/ear\s*drop/.test(name)) return 'ear_drops';
    if (/nasal\s*spray/.test(name)) return 'nasal_spray';
    if (/nasal\s*drop/.test(name)) return 'nasal_drops';
    if (/\bointment\b/.test(name)) return 'ointment';
    if (/\bcream\b/.test(name)) return 'cream';
    if (/\bgel\b/.test(name)) return 'gel';
    if (/\bpowder\b/.test(name)) return 'powder';
    if (/\bpatch\b/.test(name)) return 'patch';
    if (/\bsuppository\b/.test(name)) return 'suppository';
  }
  if (DOSAGE_FORM_CATEGORIES.includes(row.item_type)) {
    return row.item_type;
  }
  return 'other';
}

export function convertDbItemToStructured(row: any): StructuredMedicationItem {
  const dosageForm = inferLegacyCategory(row);
  const cfg = getCategoryConfig(dosageForm);
  const isLegacy = !row.dosage_form && !row.frequency_type;
  const rawFood = row.food_relation || (isLegacy ? row.dose_relation || '' : '');
  const safeFoodRelation = cfg.supportsFoodTiming ? rawFood : 'not_applicable';

  // Never fabricate missing route/dose for legacy items
  return {
    id: row.id,
    sortOrder: Number(row.sort_order) || 0,
    drugId: row.drug_id || undefined,
    genericName: row.generic_name || row.drug_name || '',
    brandName: row.brand_name || undefined,
    displayName: row.drug_name || row.generic_name || '',
    dosageForm,
    strengthValue: row.strength_value || undefined,
    strengthUnit: row.strength_unit || undefined,
    volumeValue: row.volume_value || undefined,
    volumeUnit: row.volume_unit || undefined,
    prescribedDose: row.prescribed_dose || '',
    doseUnit: row.dose_unit || '',
    route: row.route || '',
    frequencyType: (FREQUENCY_TYPES.includes(row.frequency_type) ? row.frequency_type : 'daily_slots') as any,
    morning: Boolean(row.dose_morning),
    afternoon: Boolean(row.dose_afternoon),
    evening: Boolean(row.dose_evening),
    night: Boolean(row.dose_night),
    intervalHours: row.interval_hours ? Number(row.interval_hours) : undefined,
    specificTimes: Array.isArray(row.specific_times) ? row.specific_times : undefined,
    customFrequencyText: row.frequency_label || undefined,
    prnIndication: row.prn_indication || undefined,
    prnMaxDaily: row.prn_max_daily || undefined,
    foodRelation: safeFoodRelation as any,
    foodCustomInstruction: row.food_custom_instruction || undefined,
    durationValue: row.duration_value ? Number(row.duration_value) : row.num_days ? Number(row.num_days) : undefined,
    durationUnit: (DURATION_UNITS.includes(row.duration_unit) ? row.duration_unit : 'days') as any,
    durationUntilDate: row.duration_until_date || undefined,
    isOngoing: Boolean(row.is_ongoing),
    applicationSite: row.application_site || undefined,
    laterality: row.laterality || 'not_applicable',
    dispensingQuantity: row.dispensing_quantity ? Number(row.dispensing_quantity) : row.quantity ? Number(row.quantity) : undefined,
    dispensingUnit: row.dispensing_unit || row.custom_unit || undefined,
    specialInstructions: row.special_instructions || undefined,
    activeIngredients: Array.isArray(row.active_ingredients) ? row.active_ingredients : [],
    isCustom: Boolean(row.is_custom),
    isVerified: !row.is_custom,
    productSnapshot: row.product_snapshot || undefined,
  };
}

export interface FormattedPrescriptionRow {
  medicineAndStrength: string;
  secondaryMeta?: string;
  prescribedDose: string;
  frequencyAndTiming: string;
  routeAndInstructions: string;
  duration: string;
}

export function formatFoodRelationLabel(
  relation?: StructuredFoodRelation,
  customInstruction?: string
): string | null {
  switch (relation) {
    case 'before_food':
      return 'Before food';
    case 'after_food':
      return 'After food';
    case 'with_food':
      return 'With food';
    case 'empty_stomach':
      return 'Empty stomach';
    case 'independent':
      return 'Independent of food';
    case 'custom':
      return customInstruction?.trim() || null;
    case 'not_applicable':
    default:
      return null;
  }
}

export function formatLateralityLabel(
  laterality?: LateralityOption,
  kind?: 'eye' | 'ear' | null
): string | null {
  if (!laterality || laterality === 'not_applicable') return null;
  const noun = kind === 'ear' ? 'Ear' : kind === 'eye' ? 'Eye' : 'Side';
  const plural = kind === 'ear' ? 'Ears' : kind === 'eye' ? 'Eyes' : 'Sides';
  if (laterality === 'left') return `Left ${noun}`;
  if (laterality === 'right') return `Right ${noun}`;
  if (laterality === 'both') return `Both ${plural}`;
  return null;
}

export function formatFrequencyAndTiming(item: StructuredMedicationItem): string {
  const parts: string[] = [];

  if (item.frequencyType === 'single_dose') {
    parts.push('Single administration (STAT)');
  } else if (item.frequencyType === 'interval') {
    parts.push(item.intervalHours ? `Every ${item.intervalHours} hours` : 'Fixed interval');
  } else if (item.frequencyType === 'specific_times') {
    const times = (item.specificTimes || []).filter(Boolean);
    parts.push(times.length > 0 ? `At ${times.join(', ')}` : 'Specific times');
  } else if (item.frequencyType === 'as_needed') {
    const prnBits = ['As needed (PRN)'];
    if (item.prnIndication?.trim()) prnBits.push(`for ${item.prnIndication.trim()}`);
    if (item.prnMaxDaily?.trim()) prnBits.push(`(Max: ${item.prnMaxDaily.trim()})`);
    parts.push(prnBits.join(' '));
  } else if (item.frequencyType === 'custom') {
    parts.push(item.customFrequencyText?.trim() || 'As directed');
  } else {
    const slots: string[] = [];
    if (item.morning) slots.push('Morning');
    if (item.afternoon) slots.push('Afternoon');
    if (item.evening) slots.push('Evening');
    if (item.night) slots.push('Night');

    if (slots.length === 0) {
      parts.push('As directed');
    } else if (slots.length === 1) {
      parts.push(`${slots[0]} only`);
    } else if (slots.length === 2) {
      parts.push(`${slots[0]} & ${slots[1]}`);
    } else {
      parts.push(`${slots.slice(0, -1).join(', ')} & ${slots[slots.length - 1]}`);
    }
  }

  const cfg = getCategoryConfig(item.dosageForm);
  if (cfg.supportsFoodTiming) {
    const foodLabel = formatFoodRelationLabel(item.foodRelation, item.foodCustomInstruction);
    if (foodLabel) {
      parts.push(foodLabel);
    }
  }

  return parts.join(' · ');
}

export function formatDurationCell(item: StructuredMedicationItem): string {
  if (item.frequencyType === 'single_dose' || item.durationUnit === 'single_dose') {
    return 'Single dose';
  }
  if (item.durationUnit === 'ongoing' || item.isOngoing) {
    return 'Ongoing (Continue till review)';
  }
  if (item.durationUnit === 'until_date' && item.durationUntilDate) {
    const d = new Date(item.durationUntilDate);
    if (!Number.isNaN(d.getTime())) {
      return `Until ${d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })}`;
    }
    return `Until ${item.durationUntilDate}`;
  }
  if (!item.durationValue || item.durationValue <= 0) {
    return item.frequencyType === 'as_needed' ? 'As needed' : '—';
  }
  const unitSingular: Record<string, string> = { days: 'Day', weeks: 'Week', months: 'Month' };
  const unitPlural: Record<string, string> = { days: 'Days', weeks: 'Weeks', months: 'Months' };
  const label = item.durationValue === 1 ? unitSingular[item.durationUnit] || 'Day' : unitPlural[item.durationUnit] || 'Days';
  return `${item.durationValue} ${label}`;
}

export function formatStructuredMedicationRow(item: StructuredMedicationItem): FormattedPrescriptionRow {
  const cfg = getCategoryConfig(item.dosageForm);
  const strengthText =
    item.strengthValue && item.strengthUnit
      ? `${item.strengthValue}${item.strengthUnit}`
      : item.strengthValue || '';

  const medicineAndStrength =
    strengthText && !item.displayName.toLowerCase().includes(strengthText.toLowerCase())
      ? `${item.displayName} (${strengthText})`
      : item.displayName;

  const secondaryBits: string[] = [cfg.label];
  if (item.genericName && item.brandName && !item.displayName.toLowerCase().includes(item.genericName.toLowerCase())) {
    secondaryBits.push(`Generic: ${item.genericName}`);
  }
  if (item.volumeValue && item.volumeUnit) {
    secondaryBits.push(`Vol: ${item.volumeValue} ${item.volumeUnit}`);
  }
  if (item.formulationNote?.trim()) {
    secondaryBits.push(item.formulationNote.trim());
  }
  if (item.isCustom) {
    secondaryBits.push('Custom entry');
  }

  const doseParts = [item.prescribedDose?.trim(), item.doseUnit?.trim()].filter(Boolean);
  const prescribedDose = doseParts.length > 0 ? doseParts.join(' ') : 'As directed';

  const routeBits: string[] = [];
  if (item.route?.trim()) routeBits.push(item.route.trim());
  const latLabel = formatLateralityLabel(item.laterality, cfg.requiresLaterality);
  if (latLabel) routeBits.push(latLabel);
  if (item.applicationSite?.trim()) routeBits.push(`Site: ${item.applicationSite.trim()}`);
  if (item.replacementInterval?.trim()) routeBits.push(`Change: ${item.replacementInterval.trim()}`);
  if (item.preparationInstructions?.trim()) routeBits.push(`Prep: ${item.preparationInstructions.trim()}`);
  if (item.specialInstructions?.trim()) routeBits.push(item.specialInstructions.trim());

  const rawUnit = item.dispensingUnit || cfg.dispensingUnit;
  const formatDispUnit = (qty: number, unit: string): string => {
    if (qty === 1) {
      if (unit === 'units') return 'unit';
      if (unit === 'tablets') return 'tablet';
      if (unit === 'capsules') return 'capsule';
      if (unit === 'vials / ampoules') return 'vial / ampoule';
      if (unit === 'respules') return 'respule';
      if (unit === 'sachets') return 'sachet';
      if (unit === 'patches') return 'patch';
      if (unit === 'suppositories') return 'suppository';
      return unit;
    }
    if (unit === 'bottle') return 'bottles';
    if (unit === 'inhaler') return 'inhalers';
    if (unit === 'tube') return 'tubes';
    return unit;
  };

  const dispQty =
    item.dispensingQuantity && item.dispensingQuantity > 0
      ? `Dispense: ${item.dispensingQuantity} ${formatDispUnit(item.dispensingQuantity, rawUnit)}`
      : null;

  return {
    medicineAndStrength,
    secondaryMeta: secondaryBits.join(' · '),
    prescribedDose,
    frequencyAndTiming: formatFrequencyAndTiming(item),
    routeAndInstructions: [routeBits.join(' · '), dispQty].filter(Boolean).join(' · ') || '—',
    duration: formatDurationCell(item),
  };
}

export function formatAllergySummary(
  status: AllergyStatus,
  allergies: PatientAllergyRecord[]
): string {
  if (status === 'no_known_allergies') return 'No Known Allergies (NKDA)';
  if (status === 'documented') {
    const active = allergies.filter((a) => a.status === 'active');
    if (active.length === 0) return 'Documented Allergy History (None active)';
    return active
      .map((a) => `${a.allergen_name}${a.reaction ? ` (${a.reaction})` : ''}${a.severity === 'severe' ? ' [SEVERE]' : ''}`)
      .join(', ');
  }
  return 'Allergy status not recorded';
}
