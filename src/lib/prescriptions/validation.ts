import { CATEGORY_CONFIG, getAvailableRoutesForItem, getCategoryConfig } from './category-config';
import type {
  ClinicalValidationIssue,
  ClinicalValidationResult,
  StructuredMedicationItem,
  StructuredPrescriptionPayload,
} from './types';

function normalizeIngredient(value: string): string {
  return value.trim().toLowerCase().replace(/[^a-z0-9+]/g, ' ').replace(/\s+/g, ' ').trim();
}

export function validateMedicationItem(
  item: StructuredMedicationItem,
  allItems: StructuredMedicationItem[],
  payload: Pick<StructuredPrescriptionPayload, 'allergyStatus' | 'allergies'>
): { errors: ClinicalValidationIssue[]; warnings: ClinicalValidationIssue[] } {
  const errors: ClinicalValidationIssue[] = [];
  const warnings: ClinicalValidationIssue[] = [];
  const cfg = getCategoryConfig(item.dosageForm);
  const itemName = item.displayName || item.genericName || 'Unnamed medication';

  const addErr = (code: string, message: string, field?: string, actionHint?: string) =>
    errors.push({ code, severity: 'error', field, itemId: item.id, itemName, message, actionHint });
  const addWarn = (code: string, message: string, field?: string, actionHint?: string) =>
    warnings.push({ code, severity: 'warning', field, itemId: item.id, itemName, message, actionHint });

  if (!item.displayName?.trim() && !item.genericName?.trim()) {
    addErr('MISSING_MEDICINE_NAME', 'Medication name is required.', 'displayName', 'Select a medicine or enter a custom name.');
  }

  if (item.needsReview) {
    addErr(
      'NEEDS_DOCTOR_REVIEW',
      `${itemName} was copied from a template or previous prescription and must be explicitly reviewed before finalisation.`,
      'needsReview',
      'Verify dose, schedule, and duration, then mark as reviewed.'
    );
  }

  if (cfg.requiresPrescribedDose && !item.prescribedDose?.trim()) {
    addErr(
      'MISSING_PRESCRIBED_DOSE',
      `${itemName}: ${cfg.doseLabel} is required.`,
      'prescribedDose',
      `Enter ${cfg.doseLabel.toLowerCase()} (e.g. ${cfg.dosePlaceholder}).`
    );
  }

  if (item.prescribedDose?.trim() && !item.doseUnit?.trim()) {
    addErr('MISSING_DOSE_UNIT', `${itemName}: Measurement unit is required.`, 'doseUnit');
  } else if (item.doseUnit?.trim() && !cfg.allowedDoseUnits.includes(item.doseUnit) && item.dosageForm !== 'other') {
    addErr(
      'INVALID_DOSE_UNIT',
      `${itemName}: Unit "${item.doseUnit}" is incompatible with ${cfg.label}.`,
      'doseUnit',
      `Use one of: ${cfg.allowedDoseUnits.join(', ')}.`
    );
  }

  if (cfg.requiresStrengthField && !item.strengthValue?.trim()) {
    addErr(
      'MISSING_STRENGTH',
      `${itemName}: Strength is required for ${cfg.label.toLowerCase()} prescriptions.`,
      'strengthValue',
      'Specify product strength (e.g. 75 mg, 1 g).'
    );
  }

  if (cfg.requiresVolumeField && !item.volumeValue?.trim()) {
    addErr(
      'MISSING_VOLUME',
      `${itemName}: Formulation volume is required (e.g. 2 ml).`,
      'volumeValue'
    );
  }

  if (cfg.requiresFormulationField && !item.formulationNote?.trim() && !item.strengthValue?.trim()) {
    addErr(
      'MISSING_FORMULATION',
      `${itemName}: Formulation / strength details are required for nebulisation.`,
      'formulationNote'
    );
  }

  // Route compatibility validation (never accept ambiguous "IV / IM" or incompatible routes)
  const allowedRoutes = getAvailableRoutesForItem(item);
  if (!item.route?.trim()) {
    addErr(
      'MISSING_ROUTE',
      `${itemName}: Administration route must be explicitly selected (${allowedRoutes.join(', ')}).`,
      'route',
      'Select a single intended route of administration.'
    );
  } else if (/iv\s*\/\s*im/i.test(item.route)) {
    addErr(
      'AMBIGUOUS_ROUTE',
      `${itemName}: Ambiguous route "${item.route}" is not allowed. Choose either IV or IM explicitly.`,
      'route'
    );
  } else if (!allowedRoutes.includes(item.route) && !(item.isCustom && cfg.allowedRoutes.includes(item.route))) {
    addErr(
      'INCOMPATIBLE_ROUTE',
      `${itemName}: Route "${item.route}" is incompatible with ${cfg.label} (${allowedRoutes.join(', ')}).`,
      'route'
    );
  }

  // Food timing validation
  const isOralLike =
    cfg.supportsFoodTiming &&
    (!item.route || ['Oral', 'Oral (Dispersed in water)', 'Dispersible (Oral)', 'Sublingual', 'Buccal', 'Chewable'].includes(item.route));
  if (!cfg.supportsFoodTiming) {
    if (item.foodRelation && item.foodRelation !== 'not_applicable') {
      addErr(
        'INCOMPATIBLE_FOOD_TIMING',
        `${itemName}: Food timing ("${item.foodRelation.replace(/_/g, ' ')}") is not applicable to ${cfg.label}.`,
        'foodRelation'
      );
    }
  } else if (isOralLike) {
    if (!item.foodRelation) {
      addErr(
        'MISSING_FOOD_TIMING',
        `${itemName}: Please select food relationship (or "Independent of food").`,
        'foodRelation'
      );
    } else if (item.allowedFoodRelations && item.allowedFoodRelations.length > 0 && !item.allowedFoodRelations.includes(item.foodRelation)) {
      addErr(
        'INCOMPATIBLE_FOOD_TIMING',
        `${itemName}: "${item.foodRelation.replace(/_/g, ' ')}" does not match verified food guidance for this product.`,
        'foodRelation'
      );
    }
    if (item.foodRelation === 'custom' && !item.foodCustomInstruction?.trim()) {
      addErr(
        'MISSING_CUSTOM_FOOD_INSTRUCTION',
        `${itemName}: Enter custom food instruction details.`,
        'foodCustomInstruction'
      );
    }
  }

  // Laterality for eye & ear drops
  if (cfg.requiresLaterality) {
    if (!item.laterality || item.laterality === 'not_applicable') {
      addErr(
        'MISSING_LATERALITY',
        `${itemName}: Specify affected ${cfg.requiresLaterality} (Left, Right, or Both).`,
        'laterality'
      );
    }
  }

  // Application site & patch replacement interval & preparation instructions
  if (cfg.requiresApplicationSite && !item.applicationSite?.trim()) {
    addErr(
      'MISSING_APPLICATION_SITE',
      `${itemName}: Specify application site / area.`,
      'applicationSite'
    );
  }
  if (cfg.requiresReplacementInterval && !item.replacementInterval?.trim()) {
    addErr(
      'MISSING_REPLACEMENT_INTERVAL',
      `${itemName}: Specify patch replacement interval (e.g. Every 72 hours).`,
      'replacementInterval'
    );
  }
  if (cfg.requiresPreparationInstructions && !item.preparationInstructions?.trim()) {
    addErr(
      'MISSING_PREPARATION_INSTRUCTIONS',
      `${itemName}: Specify preparation / reconstitution instructions (e.g. dissolve in water).`,
      'preparationInstructions'
    );
  }

  // Frequency validation
  if (item.frequencyType === 'daily_slots') {
    if (!item.morning && !item.afternoon && !item.evening && !item.night) {
      addErr(
        'MISSING_FREQUENCY',
        `${itemName}: Select at least one administration time (Morning, Afternoon, Evening, or Night) or switch schedule mode.`,
        'frequencyType'
      );
    }
  } else if (item.frequencyType === 'interval') {
    if (!item.intervalHours || item.intervalHours < 1 || item.intervalHours > 168) {
      addErr('INVALID_INTERVAL', `${itemName}: Enter valid interval hours (1–168).`, 'intervalHours');
    }
  } else if (item.frequencyType === 'specific_times') {
    if (!item.specificTimes || item.specificTimes.filter((t) => t.trim()).length === 0) {
      addErr('MISSING_SPECIFIC_TIMES', `${itemName}: Enter at least one specific administration time.`, 'specificTimes');
    }
  } else if (item.frequencyType === 'as_needed') {
    if (!item.prnIndication?.trim() || !item.prnMaxDaily?.trim()) {
      addErr(
        'INCOMPLETE_PRN_INSTRUCTIONS',
        `${itemName}: As-needed (PRN) prescriptions require both indication and maximum daily limit.`,
        'prnMaxDaily'
      );
    }
  } else if (item.frequencyType === 'custom' && !item.customFrequencyText?.trim()) {
    addErr('MISSING_CUSTOM_SCHEDULE', `${itemName}: Enter custom schedule details.`, 'customFrequencyText');
  }

  // Duration & contradiction validation
  const isSingleDose = item.frequencyType === 'single_dose' || item.durationUnit === 'single_dose';
  if (item.frequencyType === 'single_dose') {
    if (item.durationUnit === 'ongoing' || item.isOngoing) {
      addErr(
        'CONTRADICTORY_SCHEDULE',
        `${itemName}: Single-dose administration cannot be combined with ongoing duration.`,
        'durationUnit'
      );
    } else if (item.durationValue && item.durationValue > 1 && item.durationUnit !== 'single_dose') {
      addErr(
        'CONTRADICTORY_SCHEDULE',
        `${itemName}: Single-dose schedule contradicts multi-day duration (${item.durationValue} ${item.durationUnit}).`,
        'durationValue'
      );
    }
  } else if (item.durationUnit === 'until_date') {
    if (!item.durationUntilDate) {
      addErr('MISSING_DURATION_DATE', `${itemName}: Specify end date for treatment.`, 'durationUntilDate');
    }
  } else if (item.durationUnit === 'ongoing' || item.isOngoing) {
    // Valid ongoing medication
  } else if (cfg.requiresDuration && item.frequencyType !== 'as_needed') {
    if (!item.durationValue || item.durationValue < 1) {
      addErr('MISSING_DURATION', `${itemName}: Enter treatment duration.`, 'durationValue');
    }
  } else if (!isSingleDose && item.durationValue !== undefined && item.durationValue < 1) {
    addErr('INVALID_DURATION', `${itemName}: Duration must be at least 1.`, 'durationValue');
  }

  // Safety Warning: Patient Allergy Check
  if (payload.allergyStatus === 'documented' && payload.allergies.length > 0) {
    const activeAllergies = payload.allergies.filter((a) => a.status === 'active');
    const candidateNames = [item.genericName, item.brandName || '', item.displayName, ...(item.activeIngredients || [])]
      .map(normalizeIngredient)
      .filter(Boolean);

    for (const allergy of activeAllergies) {
      const allergenNorm = normalizeIngredient(allergy.allergen_name);
      if (!allergenNorm) continue;
      const hit = candidateNames.some(
        (c) => c.length >= 3 && allergenNorm.length >= 3 && (c.includes(allergenNorm) || allergenNorm.includes(c))
      );
      if (hit) {
        addWarn(
          'ALLERGY_MATCH',
          `ALLERGY ALERT (${allergy.severity.toUpperCase()}): Patient has documented allergy to "${allergy.allergen_name}"${allergy.reaction ? ` (${allergy.reaction})` : ''}, matching ${itemName}.`,
          'displayName',
          'Remove medicine or document explicit clinical override reason.'
        );
      }
    }
  }

  // Safety Warning: Verified High-Dose Product Alert (Parenteral Diclofenac)
  const hasDiclo = item.activeIngredients.some((ing) => ing.toLowerCase().includes('diclofenac'));
  if (hasDiclo && item.dosageForm === 'injection') {
    const dailyTimes =
      item.frequencyType === 'daily_slots'
        ? (item.morning ? 1 : 0) + (item.afternoon ? 1 : 0) + (item.evening ? 1 : 0) + (item.night ? 1 : 0)
        : item.frequencyType === 'interval' && item.intervalHours
        ? Math.max(1, Math.round(24 / item.intervalHours))
        : 1;
    const strengthMg = Number.parseFloat(item.strengthValue || '0');
    const doseNum = Number.parseFloat(item.prescribedDose || '1');
    const estimatedMgPerDay =
      item.doseUnit === 'mg' && Number.isFinite(doseNum)
        ? doseNum * dailyTimes
        : Number.isFinite(strengthMg) && strengthMg > 0
        ? strengthMg * (Number.isFinite(doseNum) && item.doseUnit !== 'infusion' ? doseNum : 1) * dailyTimes
        : 0;
    if (estimatedMgPerDay > 150) {
      addWarn(
        'PARENTERAL_MAX_DOSE',
        `${itemName}: Estimated parenteral diclofenac (${estimatedMgPerDay}mg/24h) exceeds the standard adult maximum of 150mg/24h.`,
        'prescribedDose'
      );
    }
  }

  // Safety Warning: Exact Duplicate Medication
  const sameDrugDupes = allItems.filter(
    (other) =>
      other.id !== item.id &&
      other.dosageForm === item.dosageForm &&
      normalizeIngredient(other.displayName) === normalizeIngredient(item.displayName)
  );
  if (sameDrugDupes.length > 0) {
    addWarn(
      'DUPLICATE_MEDICINE',
      `${itemName} appears multiple times in this prescription.`,
      'displayName',
      'Remove duplicate entry unless two distinct schedules are intentionally required.'
    );
  }

  return { errors, warnings };
}

export function validatePrescriptionClinical(
  payload: StructuredPrescriptionPayload,
  options: { targetStatus?: 'draft' | 'reviewed' | 'finalised' | 'amended' | 'cancelled' } = {}
): ClinicalValidationResult {
  const errors: ClinicalValidationIssue[] = [];
  const warnings: ClinicalValidationIssue[] = [];
  const targetStatus = options.targetStatus || payload.status || 'finalised';

  const requireComplete = targetStatus === 'reviewed' || targetStatus === 'finalised' || targetStatus === 'amended';

  if (requireComplete) {
    if (
      payload.items.length === 0 &&
      !payload.diagnosis?.trim() &&
      !payload.advice?.trim() &&
      payload.labTests.length === 0
    ) {
      errors.push({
        code: 'EMPTY_PRESCRIPTION',
        severity: 'error',
        message: 'Cannot finalise an empty prescription. Add at least one medication, diagnosis, test, or advice.',
      });
    }

    if (targetStatus === 'amended' && !payload.amendmentReason?.trim()) {
      errors.push({
        code: 'MISSING_AMENDMENT_REASON',
        severity: 'error',
        field: 'amendmentReason',
        message: 'Documented amendment reason is required when modifying a finalised prescription.',
      });
    }

    for (const item of payload.items) {
      const res = validateMedicationItem(item, payload.items, payload);
      errors.push(...res.errors);
      warnings.push(...res.warnings);
    }
  }

  // Cross-item duplicate active ingredient check
  const ingredientMap = new Map<string, StructuredMedicationItem[]>();
  for (const item of payload.items) {
    for (const rawIng of item.activeIngredients || []) {
      const norm = normalizeIngredient(rawIng);
      if (!norm) continue;
      const arr = ingredientMap.get(norm) || [];
      arr.push(item);
      ingredientMap.set(norm, arr);
    }
  }
  for (const [ing, itemsWithIng] of ingredientMap.entries()) {
    const distinctIds = new Set(itemsWithIng.map((i) => i.id));
    if (distinctIds.size > 1) {
      warnings.push({
        code: `DUPLICATE_INGREDIENT_${ing.toUpperCase()}`,
        severity: 'warning',
        message: `Duplicate active ingredient "${ing}" prescribed across multiple items (${itemsWithIng.map((i) => i.displayName).join(', ')}).`,
        actionHint: 'Review cumulative active ingredient exposure.',
      });
    }
  }

  if (payload.allergyStatus === 'not_recorded' && payload.items.length > 0) {
    warnings.push({
      code: 'ALLERGY_STATUS_NOT_RECORDED',
      severity: 'warning',
      field: 'allergyStatus',
      message: 'Patient allergy status has not been recorded yet.',
      actionHint: 'Confirm No Known Allergies (NKDA) or record known allergies.',
    });
  }

  // Deduplicate identical warning codes for same item
  const seenWarn = new Set<string>();
  const uniqueWarnings = warnings.filter((w) => {
    const key = `${w.code}:${w.itemId || 'global'}`;
    if (seenWarn.has(key)) return false;
    seenWarn.add(key);
    return true;
  });

  // Require acknowledgment if blocking clinical warning exists? Warnings require doctor review;
  // check if any ALLERGY_MATCH warnings lack override acknowledgment when explicitly enforced by caller.
  return {
    validForFinalise: errors.length === 0,
    errors,
    warnings: uniqueWarnings,
  };
}

export function isCategorySupported(category: string): boolean {
  return category in CATEGORY_CONFIG;
}
