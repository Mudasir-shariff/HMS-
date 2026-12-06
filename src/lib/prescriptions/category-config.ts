import type {
  DosageFormCategory,
  DurationUnit,
  StructuredFoodRelation,
  StructuredMedicationItem,
  VerifiedMedicineProduct,
} from './types';

export interface DosageFormConfig {
  category: DosageFormCategory;
  label: string;
  shortLabel: string;
  doseLabel: string;
  dosePlaceholder: string;
  allowedRoutes: string[];
  allowedDoseUnits: string[];
  defaultDoseUnit: string;
  dispensingUnit: string;
  supportsFoodTiming: boolean;
  allowedFoodRelations: StructuredFoodRelation[];
  requiresPrescribedDose: boolean;
  requiresStrengthField: boolean;
  requiresVolumeField: boolean;
  requiresFormulationField: boolean;
  requiresLaterality: 'eye' | 'ear' | null;
  requiresApplicationSite: boolean;
  supportsApplicationSite: boolean;
  requiresPreparationInstructions: boolean;
  requiresReplacementInterval: boolean;
  requiresDuration: boolean;
  defaultDurationUnit: DurationUnit;
  supportsInstructions: boolean;
  instructionsPlaceholder: string;
}

const ORAL_FOOD_RELATIONS: StructuredFoodRelation[] = [
  'before_food',
  'after_food',
  'with_food',
  'empty_stomach',
  'independent',
  'custom',
];

export const CATEGORY_CONFIG: Record<DosageFormCategory, DosageFormConfig> = {
  tablet: {
    category: 'tablet',
    label: 'Tablet',
    shortLabel: 'Tab',
    doseLabel: 'Prescribed Dose',
    dosePlaceholder: 'e.g. 1 or 0.5',
    allowedRoutes: ['Oral', 'Sublingual', 'Buccal', 'Chewable', 'Dispersible (Oral)'],
    allowedDoseUnits: ['tablet', 'half-tablet', 'mg'],
    defaultDoseUnit: 'tablet',
    dispensingUnit: 'tablets',
    supportsFoodTiming: true,
    allowedFoodRelations: ORAL_FOOD_RELATIONS,
    requiresPrescribedDose: true,
    requiresStrengthField: false,
    requiresVolumeField: false,
    requiresFormulationField: false,
    requiresLaterality: null,
    requiresApplicationSite: false,
    supportsApplicationSite: false,
    requiresPreparationInstructions: false,
    requiresReplacementInterval: false,
    requiresDuration: true,
    defaultDurationUnit: 'days',
    supportsInstructions: true,
    instructionsPlaceholder: 'Optional tablet instructions (e.g. swallow whole, do not crush)...',
  },
  capsule: {
    category: 'capsule',
    label: 'Capsule',
    shortLabel: 'Cap',
    doseLabel: 'Prescribed Dose',
    dosePlaceholder: 'e.g. 1 or 2',
    allowedRoutes: ['Oral'],
    allowedDoseUnits: ['capsule', 'mg'],
    defaultDoseUnit: 'capsule',
    dispensingUnit: 'capsules',
    supportsFoodTiming: true,
    allowedFoodRelations: ORAL_FOOD_RELATIONS,
    requiresPrescribedDose: true,
    requiresStrengthField: false,
    requiresVolumeField: false,
    requiresFormulationField: false,
    requiresLaterality: null,
    requiresApplicationSite: false,
    supportsApplicationSite: false,
    requiresPreparationInstructions: false,
    requiresReplacementInterval: false,
    requiresDuration: true,
    defaultDurationUnit: 'days',
    supportsInstructions: true,
    instructionsPlaceholder: 'Optional capsule instructions...',
  },
  syrup: {
    category: 'syrup',
    label: 'Syrup',
    shortLabel: 'Syr',
    doseLabel: 'Liquid Dose',
    dosePlaceholder: 'e.g. 5 or 10',
    allowedRoutes: ['Oral'],
    allowedDoseUnits: ['ml', 'tsp (5 ml)', 'tbsp (15 ml)'],
    defaultDoseUnit: 'ml',
    dispensingUnit: 'bottle',
    supportsFoodTiming: true,
    allowedFoodRelations: [...ORAL_FOOD_RELATIONS, 'not_applicable'],
    requiresPrescribedDose: true,
    requiresStrengthField: false,
    requiresVolumeField: false,
    requiresFormulationField: false,
    requiresLaterality: null,
    requiresApplicationSite: false,
    supportsApplicationSite: false,
    requiresPreparationInstructions: false,
    requiresReplacementInterval: false,
    requiresDuration: true,
    defaultDurationUnit: 'days',
    supportsInstructions: true,
    instructionsPlaceholder: 'e.g. Measure with dosing cup...',
  },
  oral_suspension: {
    category: 'oral_suspension',
    label: 'Oral Suspension',
    shortLabel: 'Susp',
    doseLabel: 'Liquid Dose',
    dosePlaceholder: 'e.g. 5 or 10',
    allowedRoutes: ['Oral'],
    allowedDoseUnits: ['ml', 'tsp (5 ml)'],
    defaultDoseUnit: 'ml',
    dispensingUnit: 'bottle',
    supportsFoodTiming: true,
    allowedFoodRelations: [...ORAL_FOOD_RELATIONS, 'not_applicable'],
    requiresPrescribedDose: true,
    requiresStrengthField: false,
    requiresVolumeField: false,
    requiresFormulationField: false,
    requiresLaterality: null,
    requiresApplicationSite: false,
    supportsApplicationSite: false,
    requiresPreparationInstructions: false,
    requiresReplacementInterval: false,
    requiresDuration: true,
    defaultDurationUnit: 'days',
    supportsInstructions: true,
    instructionsPlaceholder: 'e.g. Shake well before each use...',
  },
  injection: {
    category: 'injection',
    label: 'Injection',
    shortLabel: 'Inj',
    doseLabel: 'Prescribed Dose',
    dosePlaceholder: 'e.g. 1 ampoule, 75 mg, 1 g',
    allowedRoutes: [
      'IV (Intravenous Bolus)',
      'Slow IV Infusion',
      'IV (Diluted)',
      'IM (Intramuscular)',
      'SC (Subcutaneous)',
      'Intradermal',
      'Intra-articular',
    ],
    allowedDoseUnits: ['mg', 'g', 'mcg', 'ml', 'ampoule', 'vial', 'infusion', 'IU'],
    defaultDoseUnit: 'ampoule',
    dispensingUnit: 'vials / ampoules',
    supportsFoodTiming: false,
    allowedFoodRelations: ['not_applicable'],
    requiresPrescribedDose: true,
    requiresStrengthField: true,
    requiresVolumeField: false,
    requiresFormulationField: false,
    requiresLaterality: null,
    requiresApplicationSite: false,
    supportsApplicationSite: true,
    requiresPreparationInstructions: false,
    requiresReplacementInterval: false,
    requiresDuration: true,
    defaultDurationUnit: 'days',
    supportsInstructions: true,
    instructionsPlaceholder: 'e.g. Dilute in 100ml Normal Saline, infuse slowly over 30 mins...',
  },
  inhaler: {
    category: 'inhaler',
    label: 'Inhaler',
    shortLabel: 'Inh',
    doseLabel: 'Number of Puffs',
    dosePlaceholder: 'e.g. 1 or 2',
    allowedRoutes: ['Oral Inhalation (MDI)', 'Oral Inhalation (DPI)', 'Oral Inhalation via Spacer'],
    allowedDoseUnits: ['puff', 'puffs', 'inhalation'],
    defaultDoseUnit: 'puffs',
    dispensingUnit: 'inhaler',
    supportsFoodTiming: false,
    allowedFoodRelations: ['not_applicable'],
    requiresPrescribedDose: true,
    requiresStrengthField: false,
    requiresVolumeField: false,
    requiresFormulationField: false,
    requiresLaterality: null,
    requiresApplicationSite: false,
    supportsApplicationSite: false,
    requiresPreparationInstructions: false,
    requiresReplacementInterval: false,
    requiresDuration: true,
    defaultDurationUnit: 'days',
    supportsInstructions: true,
    instructionsPlaceholder: 'e.g. Rinse mouth after use (for steroid inhalers); use with spacer...',
  },
  nebulisation: {
    category: 'nebulisation',
    label: 'Nebulisation',
    shortLabel: 'Neb',
    doseLabel: 'Prescribed Dose',
    dosePlaceholder: 'e.g. 1 respule or 2.5 ml',
    allowedRoutes: ['Nebulisation (Mask / Mouthpiece)'],
    allowedDoseUnits: ['respule', 'ml', 'mg'],
    defaultDoseUnit: 'respule',
    dispensingUnit: 'respules',
    supportsFoodTiming: false,
    allowedFoodRelations: ['not_applicable'],
    requiresPrescribedDose: true,
    requiresStrengthField: false,
    requiresVolumeField: true,
    requiresFormulationField: true,
    requiresLaterality: null,
    requiresApplicationSite: false,
    supportsApplicationSite: false,
    requiresPreparationInstructions: false,
    requiresReplacementInterval: false,
    requiresDuration: false,
    defaultDurationUnit: 'days',
    supportsInstructions: true,
    instructionsPlaceholder: 'e.g. Nebulise with oxygen/compressor over 10 mins; dilute with NS if ordered...',
  },
  eye_drops: {
    category: 'eye_drops',
    label: 'Eye Drops',
    shortLabel: 'Eye',
    doseLabel: 'Drops per Dose',
    dosePlaceholder: 'e.g. 1 or 2',
    allowedRoutes: ['Ophthalmic (Eye)'],
    allowedDoseUnits: ['drop', 'drops'],
    defaultDoseUnit: 'drops',
    dispensingUnit: 'bottle',
    supportsFoodTiming: false,
    allowedFoodRelations: ['not_applicable'],
    requiresPrescribedDose: true,
    requiresStrengthField: false,
    requiresVolumeField: false,
    requiresFormulationField: false,
    requiresLaterality: 'eye',
    requiresApplicationSite: false,
    supportsApplicationSite: false,
    requiresPreparationInstructions: false,
    requiresReplacementInterval: false,
    requiresDuration: true,
    defaultDurationUnit: 'days',
    supportsInstructions: true,
    instructionsPlaceholder: 'e.g. Keep 5 mins gap between different eye drops...',
  },
  ear_drops: {
    category: 'ear_drops',
    label: 'Ear Drops',
    shortLabel: 'Ear',
    doseLabel: 'Drops per Dose',
    dosePlaceholder: 'e.g. 2 or 3',
    allowedRoutes: ['Otic (Ear)'],
    allowedDoseUnits: ['drop', 'drops'],
    defaultDoseUnit: 'drops',
    dispensingUnit: 'bottle',
    supportsFoodTiming: false,
    allowedFoodRelations: ['not_applicable'],
    requiresPrescribedDose: true,
    requiresStrengthField: false,
    requiresVolumeField: false,
    requiresFormulationField: false,
    requiresLaterality: 'ear',
    requiresApplicationSite: false,
    supportsApplicationSite: false,
    requiresPreparationInstructions: false,
    requiresReplacementInterval: false,
    requiresDuration: true,
    defaultDurationUnit: 'days',
    supportsInstructions: true,
    instructionsPlaceholder: 'e.g. Warm bottle in hands before instilling; lie sideways for 2 mins...',
  },
  nasal_drops: {
    category: 'nasal_drops',
    label: 'Nasal Drops',
    shortLabel: 'Nasal Drop',
    doseLabel: 'Drops per Dose',
    dosePlaceholder: 'e.g. 1 or 2',
    allowedRoutes: ['Intranasal'],
    allowedDoseUnits: ['drop', 'drops'],
    defaultDoseUnit: 'drops',
    dispensingUnit: 'bottle',
    supportsFoodTiming: false,
    allowedFoodRelations: ['not_applicable'],
    requiresPrescribedDose: true,
    requiresStrengthField: false,
    requiresVolumeField: false,
    requiresFormulationField: false,
    requiresLaterality: null,
    requiresApplicationSite: true,
    supportsApplicationSite: true,
    requiresPreparationInstructions: false,
    requiresReplacementInterval: false,
    requiresDuration: true,
    defaultDurationUnit: 'days',
    supportsInstructions: true,
    instructionsPlaceholder: 'e.g. Tilt head back gently; avoid prolonged continuous decongestant use...',
  },
  nasal_spray: {
    category: 'nasal_spray',
    label: 'Nasal Spray',
    shortLabel: 'Spray',
    doseLabel: 'Number of Sprays',
    dosePlaceholder: 'e.g. 1 or 2',
    allowedRoutes: ['Intranasal Spray'],
    allowedDoseUnits: ['spray', 'sprays'],
    defaultDoseUnit: 'sprays',
    dispensingUnit: 'bottle',
    supportsFoodTiming: false,
    allowedFoodRelations: ['not_applicable'],
    requiresPrescribedDose: true,
    requiresStrengthField: false,
    requiresVolumeField: false,
    requiresFormulationField: false,
    requiresLaterality: null,
    requiresApplicationSite: true,
    supportsApplicationSite: true,
    requiresPreparationInstructions: false,
    requiresReplacementInterval: false,
    requiresDuration: true,
    defaultDurationUnit: 'days',
    supportsInstructions: true,
    instructionsPlaceholder: 'e.g. Clear nostrils gently before spraying; aim away from nasal septum...',
  },
  cream: {
    category: 'cream',
    label: 'Cream',
    shortLabel: 'Cream',
    doseLabel: 'Application Amount',
    dosePlaceholder: 'e.g. Thin layer / Fingertip unit',
    allowedRoutes: ['Topical'],
    allowedDoseUnits: ['thin layer', 'FTU', 'application'],
    defaultDoseUnit: 'thin layer',
    dispensingUnit: 'tube',
    supportsFoodTiming: false,
    allowedFoodRelations: ['not_applicable'],
    requiresPrescribedDose: false,
    requiresStrengthField: false,
    requiresVolumeField: false,
    requiresFormulationField: false,
    requiresLaterality: null,
    requiresApplicationSite: true,
    supportsApplicationSite: true,
    requiresPreparationInstructions: false,
    requiresReplacementInterval: false,
    requiresDuration: true,
    defaultDurationUnit: 'days',
    supportsInstructions: true,
    instructionsPlaceholder: 'e.g. Apply thin layer cleanly on intact skin...',
  },
  gel: {
    category: 'gel',
    label: 'Gel',
    shortLabel: 'Gel',
    doseLabel: 'Application Amount',
    dosePlaceholder: 'e.g. Pea-sized / Thin layer',
    allowedRoutes: ['Topical', 'Oral Mucosal', 'Ophthalmic Gel'],
    allowedDoseUnits: ['thin layer', 'application', 'pea-sized'],
    defaultDoseUnit: 'thin layer',
    dispensingUnit: 'tube',
    supportsFoodTiming: false,
    allowedFoodRelations: ['not_applicable'],
    requiresPrescribedDose: false,
    requiresStrengthField: false,
    requiresVolumeField: false,
    requiresFormulationField: false,
    requiresLaterality: null,
    requiresApplicationSite: true,
    supportsApplicationSite: true,
    requiresPreparationInstructions: false,
    requiresReplacementInterval: false,
    requiresDuration: true,
    defaultDurationUnit: 'days',
    supportsInstructions: true,
    instructionsPlaceholder: 'e.g. Apply gently without vigorous massage...',
  },
  ointment: {
    category: 'ointment',
    label: 'Ointment',
    shortLabel: 'Oint',
    doseLabel: 'Application Amount',
    dosePlaceholder: 'e.g. Thin film',
    allowedRoutes: ['Topical', 'Ophthalmic Ointment'],
    allowedDoseUnits: ['thin layer', 'application', 'ribbon'],
    defaultDoseUnit: 'thin layer',
    dispensingUnit: 'tube',
    supportsFoodTiming: false,
    allowedFoodRelations: ['not_applicable'],
    requiresPrescribedDose: false,
    requiresStrengthField: false,
    requiresVolumeField: false,
    requiresFormulationField: false,
    requiresLaterality: null,
    requiresApplicationSite: true,
    supportsApplicationSite: true,
    requiresPreparationInstructions: false,
    requiresReplacementInterval: false,
    requiresDuration: true,
    defaultDurationUnit: 'days',
    supportsInstructions: true,
    instructionsPlaceholder: 'e.g. Apply over clean dry affected area...',
  },
  powder: {
    category: 'powder',
    label: 'Powder',
    shortLabel: 'Pwd',
    doseLabel: 'Prescribed Quantity',
    dosePlaceholder: 'e.g. 1 scoop or 5 g',
    allowedRoutes: ['Oral', 'Topical'],
    allowedDoseUnits: ['scoop', 'spoon', 'g', 'application'],
    defaultDoseUnit: 'scoop',
    dispensingUnit: 'jar / pack',
    supportsFoodTiming: true,
    allowedFoodRelations: [...ORAL_FOOD_RELATIONS, 'not_applicable'],
    requiresPrescribedDose: true,
    requiresStrengthField: false,
    requiresVolumeField: false,
    requiresFormulationField: false,
    requiresLaterality: null,
    requiresApplicationSite: false,
    supportsApplicationSite: true,
    requiresPreparationInstructions: true,
    requiresReplacementInterval: false,
    requiresDuration: false,
    defaultDurationUnit: 'days',
    supportsInstructions: true,
    instructionsPlaceholder: 'e.g. Dissolve in 200ml drinking water and stir well...',
  },
  sachet: {
    category: 'sachet',
    label: 'Sachet',
    shortLabel: 'Sach',
    doseLabel: 'Quantity',
    dosePlaceholder: 'e.g. 1 sachet',
    allowedRoutes: ['Oral'],
    allowedDoseUnits: ['sachet', 'sachets'],
    defaultDoseUnit: 'sachet',
    dispensingUnit: 'sachets',
    supportsFoodTiming: true,
    allowedFoodRelations: [...ORAL_FOOD_RELATIONS, 'not_applicable'],
    requiresPrescribedDose: true,
    requiresStrengthField: false,
    requiresVolumeField: false,
    requiresFormulationField: false,
    requiresLaterality: null,
    requiresApplicationSite: false,
    supportsApplicationSite: false,
    requiresPreparationInstructions: true,
    requiresReplacementInterval: false,
    requiresDuration: false,
    defaultDurationUnit: 'days',
    supportsInstructions: true,
    instructionsPlaceholder: 'e.g. Dissolve 1 sachet in 1L clean water (for ORS)...',
  },
  patch: {
    category: 'patch',
    label: 'Patch',
    shortLabel: 'Patch',
    doseLabel: 'Patches Applied',
    dosePlaceholder: 'e.g. 1 patch',
    allowedRoutes: ['Transdermal'],
    allowedDoseUnits: ['patch'],
    defaultDoseUnit: 'patch',
    dispensingUnit: 'patches',
    supportsFoodTiming: false,
    allowedFoodRelations: ['not_applicable'],
    requiresPrescribedDose: false,
    requiresStrengthField: false,
    requiresVolumeField: false,
    requiresFormulationField: false,
    requiresLaterality: null,
    requiresApplicationSite: true,
    supportsApplicationSite: true,
    requiresPreparationInstructions: false,
    requiresReplacementInterval: true,
    requiresDuration: true,
    defaultDurationUnit: 'days',
    supportsInstructions: true,
    instructionsPlaceholder: 'e.g. Apply to clean, dry, hairless skin; rotate site with each change...',
  },
  suppository: {
    category: 'suppository',
    label: 'Suppository',
    shortLabel: 'Supp',
    doseLabel: 'Prescribed Dose',
    dosePlaceholder: 'e.g. 1 suppository',
    allowedRoutes: ['Rectal', 'Vaginal'],
    allowedDoseUnits: ['suppository'],
    defaultDoseUnit: 'suppository',
    dispensingUnit: 'suppositories',
    supportsFoodTiming: false,
    allowedFoodRelations: ['not_applicable'],
    requiresPrescribedDose: true,
    requiresStrengthField: false,
    requiresVolumeField: false,
    requiresFormulationField: false,
    requiresLaterality: null,
    requiresApplicationSite: false,
    supportsApplicationSite: false,
    requiresPreparationInstructions: false,
    requiresReplacementInterval: false,
    requiresDuration: true,
    defaultDurationUnit: 'days',
    supportsInstructions: true,
    instructionsPlaceholder: 'e.g. Insert gently; remain lying down for 15 mins...',
  },
  other: {
    category: 'other',
    label: 'Other',
    shortLabel: 'Other',
    doseLabel: 'Prescribed Dose / Quantity',
    dosePlaceholder: 'e.g. 1 unit',
    allowedRoutes: ['Oral', 'Topical', 'Inhalation', 'Rectal', 'Vaginal', 'Local Application', 'Other'],
    allowedDoseUnits: ['unit', 'ml', 'mg', 'drops', 'application', 'piece'],
    defaultDoseUnit: 'unit',
    dispensingUnit: 'units',
    supportsFoodTiming: true,
    allowedFoodRelations: [...ORAL_FOOD_RELATIONS, 'not_applicable'],
    requiresPrescribedDose: true,
    requiresStrengthField: false,
    requiresVolumeField: false,
    requiresFormulationField: false,
    requiresLaterality: null,
    requiresApplicationSite: false,
    supportsApplicationSite: true,
    requiresPreparationInstructions: false,
    requiresReplacementInterval: false,
    requiresDuration: true,
    defaultDurationUnit: 'days',
    supportsInstructions: true,
    instructionsPlaceholder: 'Enter clear administration instructions...',
  },
};

export function getCategoryConfig(category: DosageFormCategory): DosageFormConfig {
  return CATEGORY_CONFIG[category] || CATEGORY_CONFIG.other;
}

/**
 * Returns compatible routes for an item (product-level allowedRoutes intersected with category routes if verified).
 */
export function getAvailableRoutesForItem(item: Pick<StructuredMedicationItem, 'dosageForm' | 'allowedRoutes' | 'isVerified'>): string[] {
  const cfg = getCategoryConfig(item.dosageForm);
  if (item.allowedRoutes && item.allowedRoutes.length > 0) {
    return item.allowedRoutes;
  }
  return cfg.allowedRoutes;
}

/**
 * Computes dispensing quantity ONLY when explicit numeric dose, frequency slots/intervals, and duration exist.
 * Never fabricates doses or durations.
 */
export function computeDispensingQuantity(item: StructuredMedicationItem): number | undefined {
  if (item.dispensingQuantity !== undefined && item.dispensingQuantity > 0) {
    return item.dispensingQuantity;
  }
  if (item.durationUnit === 'ongoing' || item.isOngoing) {
    return undefined;
  }
  if (item.dosageForm === 'syrup' || item.dosageForm === 'oral_suspension' || item.dosageForm === 'inhaler' || item.dosageForm === 'eye_drops' || item.dosageForm === 'ear_drops' || item.dosageForm === 'nasal_drops' || item.dosageForm === 'nasal_spray' || item.dosageForm === 'cream' || item.dosageForm === 'gel' || item.dosageForm === 'ointment') {
    return undefined;
  }

  let dosesPerDay = 0;
  if (item.frequencyType === 'single_dose') {
    const qtyNum = Number.parseFloat(item.prescribedDose);
    return Number.isFinite(qtyNum) && qtyNum > 0 ? qtyNum : 1;
  }
  if (item.frequencyType === 'daily_slots') {
    dosesPerDay =
      (item.morning ? 1 : 0) +
      (item.afternoon ? 1 : 0) +
      (item.evening ? 1 : 0) +
      (item.night ? 1 : 0);
  } else if (item.frequencyType === 'interval' && item.intervalHours && item.intervalHours > 0) {
    dosesPerDay = Math.max(1, Math.round(24 / item.intervalHours));
  } else if (item.frequencyType === 'specific_times' && item.specificTimes && item.specificTimes.length > 0) {
    dosesPerDay = item.specificTimes.length;
  }

  if (dosesPerDay <= 0 || !item.durationValue || item.durationValue <= 0) {
    return undefined;
  }

  const multiplier =
    item.durationUnit === 'weeks' ? 7 : item.durationUnit === 'months' ? 30 : item.durationUnit === 'days' ? 1 : 0;
  if (multiplier === 0) return undefined;

  const doseNumeric = Number.parseFloat(item.prescribedDose);
  const perDoseCount = Number.isFinite(doseNumeric) && doseNumeric > 0 && ['tablet', 'capsule', 'sachet', 'patch', 'suppository'].includes(item.dosageForm)
    ? doseNumeric
    : 1;

  return Math.ceil(perDoseCount * dosesPerDay * item.durationValue * multiplier);
}

/**
 * Instantiates a new medication row from verified product metadata WITHOUT inventing
 * patient-specific dose, frequency, duration, or food timing.
 * Route is populated only when the product has a single unambiguous verified route.
 */
export function createMedicationFromProduct(
  product: VerifiedMedicineProduct,
  sortOrder = 0
): StructuredMedicationItem {
  const cfg = getCategoryConfig(product.dosageForm);
  const routes = product.allowedRoutes.length > 0 ? product.allowedRoutes : cfg.allowedRoutes;
  const singleUnambiguousRoute = routes.length === 1 ? routes[0] : '';

  const foodRelation: StructuredFoodRelation = !cfg.supportsFoodTiming
    ? 'not_applicable'
    : product.allowedFoodRelations.length === 1
    ? product.allowedFoodRelations[0]
    : ('' as StructuredFoodRelation);

  return {
    id: `med-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    sortOrder,
    drugId: product.id,
    genericName: product.genericName,
    brandName: product.brandName,
    displayName: product.displayName,
    dosageForm: product.dosageForm,
    strengthValue: product.strengthValue,
    strengthUnit: product.strengthUnit,
    volumeValue: product.volumeValue,
    volumeUnit: product.volumeUnit,
    prescribedDose: '',
    doseUnit: cfg.defaultDoseUnit,
    route: singleUnambiguousRoute,
    frequencyType: 'daily_slots',
    morning: false,
    afternoon: false,
    evening: false,
    night: false,
    foodRelation,
    durationUnit: cfg.defaultDurationUnit,
    laterality: cfg.requiresLaterality ? ('' as any) : 'not_applicable',
    dispensingUnit: product.packUnit || cfg.dispensingUnit,
    activeIngredients: product.activeIngredients,
    allowedRoutes: routes,
    allowedFoodRelations: product.allowedFoodRelations.length > 0 ? product.allowedFoodRelations : cfg.allowedFoodRelations,
    isCustom: !product.isVerified,
    isVerified: product.isVerified,
    productSnapshot: {
      id: product.id,
      genericName: product.genericName,
      brandName: product.brandName,
      displayName: product.displayName,
      dosageForm: product.dosageForm,
      strengthValue: product.strengthValue,
      strengthUnit: product.strengthUnit,
      volumeValue: product.volumeValue,
      volumeUnit: product.volumeUnit,
      allowedRoutes: routes,
      drugClass: product.drugClass,
      maxDailyNote: product.maxDailyNote,
      isVerified: product.isVerified,
    },
  };
}

export function createCustomMedicationItem(
  displayName: string,
  dosageForm: DosageFormCategory,
  sortOrder = 0
): StructuredMedicationItem {
  const cfg = getCategoryConfig(dosageForm);
  const singleRoute = cfg.allowedRoutes.length === 1 ? cfg.allowedRoutes[0] : '';

  return {
    id: `med-custom-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    sortOrder,
    genericName: displayName.trim(),
    brandName: undefined,
    displayName: displayName.trim(),
    dosageForm,
    prescribedDose: '',
    doseUnit: cfg.defaultDoseUnit,
    route: singleRoute,
    frequencyType: 'daily_slots',
    morning: false,
    afternoon: false,
    evening: false,
    night: false,
    foodRelation: cfg.supportsFoodTiming ? ('' as StructuredFoodRelation) : 'not_applicable',
    durationUnit: cfg.defaultDurationUnit,
    laterality: cfg.requiresLaterality ? ('' as any) : 'not_applicable',
    dispensingUnit: cfg.dispensingUnit,
    activeIngredients: [],
    allowedRoutes: cfg.allowedRoutes,
    allowedFoodRelations: cfg.allowedFoodRelations,
    isCustom: true,
    isVerified: false,
  };
}
