'use client';

import {
  ArrowDown,
  ArrowUp,
  Check,
  Copy,
  AlertTriangle,
  X,
  CheckCircle2,
} from 'lucide-react';
import { clsx } from 'clsx';
import {
  CATEGORY_CONFIG,
  computeDispensingQuantity,
  getAvailableRoutesForItem,
  getCategoryConfig,
} from '@/lib/prescriptions/category-config';
import { formatStructuredMedicationRow } from '@/lib/prescriptions/formatting';
import {
  DOSAGE_FORM_CATEGORIES,
  DURATION_UNITS,
  FREQUENCY_TYPES,
  type ClinicalValidationIssue,
  type DosageFormCategory,
  type DurationUnit,
  type FrequencyType,
  type LateralityOption,
  type StructuredFoodRelation,
  type StructuredMedicationItem,
} from '@/lib/prescriptions/types';

interface DynamicMedicationCardProps {
  item: StructuredMedicationItem;
  index: number;
  total: number;
  issues: ClinicalValidationIssue[];
  disabled?: boolean;
  onChange: (updated: StructuredMedicationItem) => void;
  onMoveUp: () => void;
  onMoveDown: () => void;
  onDuplicate: () => void;
  onRemove: () => void;
}

const FOOD_LABELS: Record<StructuredFoodRelation, string> = {
  before_food: 'Before Food',
  after_food: 'After Food',
  with_food: 'With Food',
  empty_stomach: 'Empty Stomach',
  independent: 'Independent of Food',
  custom: 'Custom Timing',
  not_applicable: 'Not Applicable',
};

const FREQ_MODE_LABELS: Record<FrequencyType, string> = {
  daily_slots: 'Morning / Afternoon / Evening / Night',
  interval: 'Every N Hours',
  specific_times: 'Specific Clock Times',
  single_dose: 'Single Dose (STAT)',
  as_needed: 'As Needed (PRN)',
  custom: 'Custom Schedule',
};

export function DynamicMedicationCard({
  item,
  index,
  total,
  issues,
  disabled = false,
  onChange,
  onMoveUp,
  onMoveDown,
  onDuplicate,
  onRemove,
}: DynamicMedicationCardProps) {
  const cfg = getCategoryConfig(item.dosageForm);
  const availableRoutes = getAvailableRoutesForItem(item);
  const formattedPreview = formatStructuredMedicationRow(item);
  const errors = issues.filter((i) => i.severity === 'error');
  const warnings = issues.filter((i) => i.severity === 'warning');
  const suggestedDispensing = computeDispensingQuantity(item);

  function patch(partial: Partial<StructuredMedicationItem>) {
    const next: StructuredMedicationItem = { ...item, ...partial };
    // Auto-clear review warning as doctor modifies the row
    if (partial.needsReview === undefined && item.needsReview) {
      next.needsReview = false;
    }
    onChange(next);
  }

  function handleDosageFormChange(nextForm: DosageFormCategory) {
    const nextCfg = getCategoryConfig(nextForm);
    const nextRoute = nextCfg.allowedRoutes.length === 1 ? nextCfg.allowedRoutes[0] : '';
    patch({
      dosageForm: nextForm,
      doseUnit: nextCfg.defaultDoseUnit,
      route: nextRoute,
      allowedRoutes: nextCfg.allowedRoutes,
      allowedFoodRelations: nextCfg.allowedFoodRelations,
      foodRelation: nextCfg.supportsFoodTiming ? ('' as any) : 'not_applicable',
      laterality: nextCfg.requiresLaterality ? ('' as any) : 'not_applicable',
      dispensingUnit: nextCfg.dispensingUnit,
      durationUnit: nextCfg.defaultDurationUnit,
    });
  }

  function handleFrequencyTypeChange(freqType: FrequencyType) {
    if (freqType === 'single_dose') {
      patch({
        frequencyType: 'single_dose',
        morning: false,
        afternoon: false,
        evening: false,
        night: false,
        durationUnit: 'single_dose',
        durationValue: 1,
        isOngoing: false,
      });
      return;
    }
    patch({
      frequencyType: freqType,
      durationUnit: item.durationUnit === 'single_dose' ? cfg.defaultDurationUnit : item.durationUnit,
    });
  }

  return (
    <div
      className={clsx(
        'bg-white rounded-[var(--r-tile)] p-4 border shadow-2xs transition-all',
        errors.length > 0
          ? 'border-red-300 ring-1 ring-red-200'
          : warnings.length > 0
          ? 'border-amber-300'
          : 'border-[var(--line-soft)] hover:border-[var(--line-strong)]'
      )}
    >
      {/* Top Row: Medicine Identity, Category Badge, Review Pill & Actions */}
      <div className="flex items-start justify-between gap-2 pb-3 border-b border-[var(--line-soft)]">
        <div className="min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-xs font-bold text-[var(--text-muted)] tabular-nums">#{index + 1}</span>
            <p className="text-sm font-bold text-[var(--text-strong)] break-words">
              {item.displayName}
            </p>
            <span className="text-[10px] uppercase font-bold px-2 py-0.5 rounded-full bg-[var(--sage-100)] text-[var(--green-900)]">
              {cfg.label}
            </span>
            {item.strengthValue && (
              <span className="text-[10px] font-mono font-semibold px-2 py-0.5 rounded-full bg-slate-100 text-slate-700">
                {item.strengthValue}{item.strengthUnit || ''}
              </span>
            )}
            {item.isCustom ? (
              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-purple-100 text-purple-800">
                Custom / Unverified
              </span>
            ) : (
              <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200">
                Verified Product
              </span>
            )}
            {item.needsReview && (
              <button
                type="button"
                disabled={disabled}
                onClick={() => patch({ needsReview: false })}
                className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 border border-amber-300 hover:bg-amber-200 cursor-pointer"
                title="Click to confirm you reviewed this copied item for the current patient"
              >
                <CheckCircle2 size={11} />
                Copied — Click to Mark Reviewed
              </button>
            )}
          </div>
          {item.genericName && item.brandName && (
            <p className="text-[11px] text-[var(--text-muted)] mt-0.5">
              Generic: {item.genericName} · Brand: {item.brandName}
            </p>
          )}
          <p className="text-[11px] text-[var(--green-800)] font-medium mt-1">
            Preview: {formattedPreview.prescribedDose} · {formattedPreview.frequencyAndTiming} · {formattedPreview.routeAndInstructions} · {formattedPreview.duration}
          </p>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            disabled={disabled || index === 0}
            onClick={onMoveUp}
            aria-label="Move medication up"
            className="h-8 w-8 flex items-center justify-center rounded-[var(--r-control)] border border-[var(--line-soft)] text-[var(--text-muted)] hover:bg-[var(--bg-tile)] disabled:opacity-30 cursor-pointer"
          >
            <ArrowUp size={13} />
          </button>
          <button
            type="button"
            disabled={disabled || index === total - 1}
            onClick={onMoveDown}
            aria-label="Move medication down"
            className="h-8 w-8 flex items-center justify-center rounded-[var(--r-control)] border border-[var(--line-soft)] text-[var(--text-muted)] hover:bg-[var(--bg-tile)] disabled:opacity-30 cursor-pointer"
          >
            <ArrowDown size={13} />
          </button>
          <button
            type="button"
            disabled={disabled}
            onClick={onDuplicate}
            aria-label="Duplicate medication row"
            title="Duplicate for review"
            className="h-8 w-8 flex items-center justify-center rounded-[var(--r-control)] border border-[var(--line-soft)] text-[var(--text-muted)] hover:bg-[var(--bg-tile)] disabled:opacity-30 cursor-pointer"
          >
            <Copy size={13} />
          </button>
          <button
            type="button"
            disabled={disabled}
            onClick={onRemove}
            aria-label={`Remove ${item.displayName}`}
            className="h-8 w-8 flex items-center justify-center rounded-full bg-[var(--danger-bg)] text-[var(--danger)] hover:brightness-95 disabled:opacity-30 cursor-pointer"
          >
            <X size={14} />
          </button>
        </div>
      </div>

      {/* Category-Aware Structured Inputs Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-3 text-xs">
        {/* Custom Entry Dosage Form Switcher */}
        {item.isCustom && (
          <div>
            <label className="block text-[11px] font-semibold text-[var(--text-muted)] mb-1">
              Dosage Form *
            </label>
            <select
              disabled={disabled}
              value={item.dosageForm}
              onChange={(e) => handleDosageFormChange(e.target.value as DosageFormCategory)}
              className="h-10 w-full rounded-[var(--r-control)] border border-[var(--line-soft)] bg-white px-2.5 text-xs font-medium"
            >
              {DOSAGE_FORM_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {CATEGORY_CONFIG[c].label}
                </option>
              ))}
            </select>
          </div>
        )}

        {/* Strength (shown for injections or custom items if needed) */}
        {(cfg.requiresStrengthField || item.isCustom) && (
          <div>
            <label className="block text-[11px] font-semibold text-[var(--text-muted)] mb-1">
              Strength {cfg.requiresStrengthField ? '*' : ''}
            </label>
            <div className="flex gap-1.5">
              <input
                type="text"
                disabled={disabled}
                value={item.strengthValue || ''}
                onChange={(e) => patch({ strengthValue: e.target.value })}
                placeholder="e.g. 75"
                className="h-10 w-1/2 rounded-[var(--r-control)] border border-[var(--line-soft)] bg-white px-2.5 text-xs"
              />
              <input
                type="text"
                disabled={disabled}
                value={item.strengthUnit || ''}
                onChange={(e) => patch({ strengthUnit: e.target.value })}
                placeholder="mg / g"
                className="h-10 w-1/2 rounded-[var(--r-control)] border border-[var(--line-soft)] bg-white px-2.5 text-xs"
              />
            </div>
          </div>
        )}

        {/* Volume (Nebulisation / Injection dilution where applicable) */}
        {(cfg.requiresVolumeField || item.dosageForm === 'injection') && (
          <div>
            <label className="block text-[11px] font-semibold text-[var(--text-muted)] mb-1">
              Volume {cfg.requiresVolumeField ? '*' : '(if diluted)'}
            </label>
            <div className="flex gap-1.5">
              <input
                type="text"
                disabled={disabled}
                value={item.volumeValue || ''}
                onChange={(e) => patch({ volumeValue: e.target.value })}
                placeholder="e.g. 2 or 100"
                className="h-10 w-1/2 rounded-[var(--r-control)] border border-[var(--line-soft)] bg-white px-2.5 text-xs"
              />
              <input
                type="text"
                disabled={disabled}
                value={item.volumeUnit || ''}
                onChange={(e) => patch({ volumeUnit: e.target.value })}
                placeholder="ml / ml NS"
                className="h-10 w-1/2 rounded-[var(--r-control)] border border-[var(--line-soft)] bg-white px-2.5 text-xs"
              />
            </div>
          </div>
        )}

        {/* Formulation (Nebulisation) */}
        {cfg.requiresFormulationField && (
          <div>
            <label className="block text-[11px] font-semibold text-[var(--text-muted)] mb-1">
              Nebulisation Formulation *
            </label>
            <input
              type="text"
              disabled={disabled}
              value={item.formulationNote || ''}
              onChange={(e) => patch({ formulationNote: e.target.value })}
              placeholder="e.g. Respule / Solution in 2ml NS"
              className="h-10 w-full rounded-[var(--r-control)] border border-[var(--line-soft)] bg-white px-2.5 text-xs"
            />
          </div>
        )}

        {/* Prescribed Dose + Dose Unit + 1-Click Quick Dose Pills */}
        <div>
          <label className="block text-[11px] font-semibold text-[var(--text-muted)] mb-1">
            {cfg.doseLabel} {cfg.requiresPrescribedDose ? '*' : ''}
          </label>
          <div className="flex gap-1.5">
            <input
              type="text"
              disabled={disabled}
              value={item.prescribedDose}
              onChange={(e) => patch({ prescribedDose: e.target.value })}
              placeholder={cfg.dosePlaceholder}
              className="h-10 w-1/2 rounded-[var(--r-control)] border border-[var(--line-soft)] bg-white px-2.5 text-xs font-semibold"
            />
            <select
              disabled={disabled}
              value={item.doseUnit}
              onChange={(e) => patch({ doseUnit: e.target.value })}
              className="h-10 w-1/2 rounded-[var(--r-control)] border border-[var(--line-soft)] bg-white px-2 text-xs"
            >
              {cfg.allowedDoseUnits.map((u) => (
                <option key={u} value={u}>
                  {u}
                </option>
              ))}
            </select>
          </div>
          {(() => {
            const quickDoses =
              item.dosageForm === 'tablet' || item.dosageForm === 'capsule'
                ? ['0.5', '1', '2']
                : item.dosageForm === 'syrup' || item.dosageForm === 'oral_suspension'
                ? ['2.5', '5', '10', '15']
                : item.dosageForm === 'eye_drops' ||
                  item.dosageForm === 'ear_drops' ||
                  item.dosageForm === 'nasal_drops' ||
                  item.dosageForm === 'nasal_spray'
                ? ['1', '2', '3']
                : ['1', '2'];
            return (
              <div className="flex flex-wrap gap-1 mt-1.5">
                {quickDoses.map((qd) => (
                  <button
                    key={qd}
                    type="button"
                    disabled={disabled}
                    onClick={() => patch({ prescribedDose: qd })}
                    className={clsx(
                      'px-2 py-0.5 rounded border text-[10.5px] font-semibold cursor-pointer transition-colors',
                      item.prescribedDose === qd
                        ? 'bg-[var(--sage-100)] border-[var(--green-700)] text-[var(--green-900)]'
                        : 'bg-white border-[var(--line-soft)] text-[var(--text-muted)] hover:text-[var(--text-strong)]'
                    )}
                  >
                    {qd === '0.5' ? '½' : qd}
                  </button>
                ))}
              </div>
            );
          })()}
        </div>

        {/* Administration Route (1-Click Pills when <=4 options, Select fallback when >4) */}
        <div>
          <label className="block text-[11px] font-semibold text-[var(--text-muted)] mb-1">
            Administration Route *
          </label>
          {availableRoutes.length <= 4 ? (
            <div className="flex flex-wrap gap-1.5">
              {availableRoutes.map((r) => (
                <button
                  key={r}
                  type="button"
                  disabled={disabled}
                  onClick={() => patch({ route: r })}
                  className={clsx(
                    'px-2.5 py-2 rounded-[var(--r-control)] border text-[11px] font-semibold cursor-pointer transition-colors',
                    item.route === r
                      ? 'bg-[var(--green-900)] border-[var(--green-900)] text-white'
                      : !item.route
                      ? 'bg-amber-50/50 border-amber-400 text-[var(--text-strong)] hover:border-[var(--green-600)]'
                      : 'bg-white border-[var(--line-soft)] text-[var(--text-body)] hover:border-[var(--green-600)]'
                  )}
                >
                  {r}
                </button>
              ))}
            </div>
          ) : (
            <select
              disabled={disabled}
              value={item.route}
              onChange={(e) => patch({ route: e.target.value })}
              className={clsx(
                'h-10 w-full rounded-[var(--r-control)] border px-2.5 text-xs font-semibold bg-white',
                !item.route ? 'border-amber-400 bg-amber-50/40' : 'border-[var(--line-soft)]'
              )}
            >
              <option value="">Select route...</option>
              {availableRoutes.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>
          )}
        </div>

        {/* Laterality (Eye / Ear Drops) */}
        {cfg.requiresLaterality && (
          <div>
            <label className="block text-[11px] font-semibold text-[var(--text-muted)] mb-1">
              Affected {cfg.requiresLaterality === 'ear' ? 'Ear' : 'Eye'} *
            </label>
            <select
              disabled={disabled}
              value={item.laterality || ''}
              onChange={(e) => patch({ laterality: e.target.value as LateralityOption })}
              className={clsx(
                'h-10 w-full rounded-[var(--r-control)] border px-2.5 text-xs font-semibold bg-white',
                !item.laterality || item.laterality === 'not_applicable'
                  ? 'border-amber-400 bg-amber-50/40'
                  : 'border-[var(--line-soft)]'
              )}
            >
              <option value="">Select side...</option>
              <option value="left">Left {cfg.requiresLaterality === 'ear' ? 'Ear' : 'Eye'}</option>
              <option value="right">Right {cfg.requiresLaterality === 'ear' ? 'Ear' : 'Eye'}</option>
              <option value="both">Both {cfg.requiresLaterality === 'ear' ? 'Ears' : 'Eyes'}</option>
            </select>
          </div>
        )}

        {/* Application Site (Cream / Gel / Ointment / Patch / Nasal) */}
        {cfg.supportsApplicationSite && (
          <div>
            <label className="block text-[11px] font-semibold text-[var(--text-muted)] mb-1">
              {item.dosageForm.startsWith('nasal') ? 'Administration Site' : 'Application Site'}{' '}
              {cfg.requiresApplicationSite ? '*' : ''}
            </label>
            <input
              type="text"
              disabled={disabled}
              value={item.applicationSite || ''}
              onChange={(e) => patch({ applicationSite: e.target.value })}
              placeholder={
                item.dosageForm.startsWith('nasal')
                  ? 'e.g. Both nostrils'
                  : 'e.g. Left knee / Lower back'
              }
              className="h-10 w-full rounded-[var(--r-control)] border border-[var(--line-soft)] bg-white px-2.5 text-xs"
            />
          </div>
        )}

        {/* Replacement Interval (Patch) */}
        {cfg.requiresReplacementInterval && (
          <div>
            <label className="block text-[11px] font-semibold text-[var(--text-muted)] mb-1">
              Replacement Interval *
            </label>
            <input
              type="text"
              disabled={disabled}
              value={item.replacementInterval || ''}
              onChange={(e) => patch({ replacementInterval: e.target.value })}
              placeholder="e.g. Every 72 hours / Weekly"
              className="h-10 w-full rounded-[var(--r-control)] border border-[var(--line-soft)] bg-white px-2.5 text-xs"
            />
          </div>
        )}

        {/* Preparation Instructions (Powder / Sachet) */}
        {cfg.requiresPreparationInstructions && (
          <div className="sm:col-span-2">
            <label className="block text-[11px] font-semibold text-[var(--text-muted)] mb-1">
              Preparation Instructions *
            </label>
            <input
              type="text"
              disabled={disabled}
              value={item.preparationInstructions || ''}
              onChange={(e) => patch({ preparationInstructions: e.target.value })}
              placeholder="e.g. Dissolve contents in 1 glass (200 ml) of water before drinking"
              className="h-10 w-full rounded-[var(--r-control)] border border-[var(--line-soft)] bg-white px-2.5 text-xs"
            />
          </div>
        )}
      </div>

      {/* Frequency & Schedule Block */}
      <div className="mt-3 pt-3 border-t border-[var(--line-soft)] space-y-2.5 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-[11px] font-semibold text-[var(--text-muted)]">Schedule Mode:</span>
            <select
              disabled={disabled}
              value={item.frequencyType}
              onChange={(e) => handleFrequencyTypeChange(e.target.value as FrequencyType)}
              className="h-9 rounded-[var(--r-control)] border border-[var(--line-soft)] bg-white px-2.5 text-xs font-semibold"
            >
              {FREQUENCY_TYPES.map((ft) => (
                <option key={ft} value={ft}>
                  {FREQ_MODE_LABELS[ft]}
                </option>
              ))}
            </select>
          </div>

          {/* Food Timing (1-Click Pills, Strictly Hidden When Not Applicable) */}
          {cfg.supportsFoodTiming && (
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="text-[11px] font-semibold text-[var(--text-muted)]">Food:</span>
              {(item.allowedFoodRelations || cfg.allowedFoodRelations).map((fr) => (
                <button
                  key={fr}
                  type="button"
                  disabled={disabled}
                  onClick={() => patch({ foodRelation: fr })}
                  className={clsx(
                    'px-2.5 py-1 rounded-[var(--r-pill)] text-[11px] font-semibold border cursor-pointer transition-colors',
                    item.foodRelation === fr
                      ? 'bg-[var(--green-900)] text-white border-[var(--green-900)]'
                      : !item.foodRelation
                      ? 'bg-amber-50/50 border-amber-300 text-[var(--text-body)] hover:border-[var(--green-600)]'
                      : 'bg-white border-[var(--line-soft)] text-[var(--text-muted)] hover:text-[var(--text-strong)]'
                  )}
                >
                  {FOOD_LABELS[fr]}
                </button>
              ))}
              {item.foodRelation === 'custom' && (
                <input
                  type="text"
                  disabled={disabled}
                  value={item.foodCustomInstruction || ''}
                  onChange={(e) => patch({ foodCustomInstruction: e.target.value })}
                  placeholder="Enter custom food timing..."
                  className="h-8 rounded-[var(--r-control)] border border-[var(--line-soft)] px-2.5 text-xs w-44"
                />
              )}
            </div>
          )}
        </div>

        {/* Dynamic Frequency Controls */}
        {item.frequencyType === 'daily_slots' && (
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              {(
                [
                  { key: 'morning', label: 'Morning', active: item.morning },
                  { key: 'afternoon', label: 'Afternoon', active: item.afternoon },
                  { key: 'evening', label: 'Evening', active: item.evening },
                  { key: 'night', label: 'Night', active: item.night },
                ] as const
              ).map((slot) => (
                <button
                  key={slot.key}
                  type="button"
                  disabled={disabled}
                  aria-pressed={slot.active}
                  onClick={() => patch({ [slot.key]: !slot.active } as any)}
                  className={clsx(
                    'px-3 py-1.5 min-h-[36px] rounded-[var(--r-pill)] text-xs font-semibold border transition-all inline-flex items-center gap-1.5 cursor-pointer',
                    slot.active
                      ? 'bg-[var(--green-900)] border-[var(--green-900)] text-white'
                      : 'bg-[var(--bg-tile)] border-[var(--line-soft)] text-[var(--text-body)] hover:border-[var(--green-600)]'
                  )}
                >
                  {slot.active && <Check size={12} />}
                  <span>{slot.label}</span>
                </button>
              ))}
              <span className="text-[10.5px] text-[var(--text-muted)]">
                (Toggle any single slot or combination)
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[10px] font-semibold text-[var(--text-muted)] uppercase tracking-wider mr-0.5">
                Quick Combinations:
              </span>
              {(
                [
                  { label: 'Morning only', m: true, a: false, e: false, n: false },
                  { label: 'Afternoon only', m: false, a: true, e: false, n: false },
                  { label: 'Night only', m: false, a: false, e: false, n: true },
                  { label: 'Morning & Night', m: true, a: false, e: false, n: true },
                  { label: 'Morning & Afternoon', m: true, a: true, e: false, n: false },
                  { label: 'Afternoon & Night', m: false, a: true, e: false, n: true },
                  { label: 'Morning, Afternoon & Night', m: true, a: true, e: false, n: true },
                  { label: 'All 4 Times', m: true, a: true, e: true, n: true },
                ] as const
              ).map((preset) => {
                const isSelected =
                  item.morning === preset.m &&
                  item.afternoon === preset.a &&
                  item.evening === preset.e &&
                  item.night === preset.n;
                return (
                  <button
                    key={preset.label}
                    type="button"
                    disabled={disabled}
                    onClick={() =>
                      patch({
                        morning: preset.m,
                        afternoon: preset.a,
                        evening: preset.e,
                        night: preset.n,
                      })
                    }
                    className={clsx(
                      'px-2 py-1 rounded-[var(--r-control)] text-[10.5px] font-medium border transition-colors cursor-pointer',
                      isSelected
                        ? 'bg-[var(--sage-100)] border-[var(--green-700)] text-[var(--green-900)] font-semibold'
                        : 'bg-white border-[var(--line-soft)] text-[var(--text-muted)] hover:text-[var(--text-strong)] hover:border-[var(--line-strong)]'
                    )}
                  >
                    {preset.label}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {item.frequencyType === 'interval' && (
          <div className="flex items-center gap-2 flex-wrap">
            <span>Repeat every</span>
            <input
              type="number"
              min={1}
              max={168}
              disabled={disabled}
              value={item.intervalHours || ''}
              onChange={(e) => patch({ intervalHours: Number(e.target.value) || undefined })}
              placeholder="e.g. 8"
              className="h-9 w-20 rounded-[var(--r-control)] border border-[var(--line-soft)] text-center px-2 text-xs font-semibold"
            />
            <span>hours</span>
            {[6, 8, 12, 24].map((h) => (
              <button
                key={h}
                type="button"
                disabled={disabled}
                onClick={() => patch({ intervalHours: h })}
                className={clsx(
                  'px-2.5 py-1 rounded-[var(--r-pill)] text-[11px] font-semibold border cursor-pointer',
                  item.intervalHours === h
                    ? 'bg-[var(--green-900)] text-white border-[var(--green-900)]'
                    : 'bg-white border-[var(--line-soft)] text-[var(--text-muted)]'
                )}
              >
                q{h}h
              </button>
            ))}
          </div>
        )}

        {item.frequencyType === 'specific_times' && (
          <div className="flex items-center gap-2 flex-wrap">
            <span>Clock times (comma-separated):</span>
            <input
              type="text"
              disabled={disabled}
              value={(item.specificTimes || []).join(', ')}
              onChange={(e) =>
                patch({
                  specificTimes: e.target.value
                    .split(',')
                    .map((s) => s.trim())
                    .filter(Boolean),
                })
              }
              placeholder="e.g. 08:00 AM, 02:00 PM, 08:00 PM"
              className="h-9 flex-1 min-w-[220px] rounded-[var(--r-control)] border border-[var(--line-soft)] px-2.5 text-xs"
            />
          </div>
        )}

        {item.frequencyType === 'as_needed' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <input
              type="text"
              disabled={disabled}
              value={item.prnIndication || ''}
              onChange={(e) => patch({ prnIndication: e.target.value })}
              placeholder="PRN indication * (e.g. Fever >100°F or severe pain)"
              className="h-9 rounded-[var(--r-control)] border border-[var(--line-soft)] px-2.5 text-xs"
            />
            <input
              type="text"
              disabled={disabled}
              value={item.prnMaxDaily || ''}
              onChange={(e) => patch({ prnMaxDaily: e.target.value })}
              placeholder="Max daily limit * (e.g. Max 3 doses in 24h)"
              className="h-9 rounded-[var(--r-control)] border border-[var(--line-soft)] px-2.5 text-xs"
            />
          </div>
        )}

        {item.frequencyType === 'custom' && (
          <input
            type="text"
            disabled={disabled}
            value={item.customFrequencyText || ''}
            onChange={(e) => patch({ customFrequencyText: e.target.value })}
            placeholder="Custom schedule * (e.g. Alternate days at bedtime; taper over 2 weeks)"
            className="h-9 w-full rounded-[var(--r-control)] border border-[var(--line-soft)] px-2.5 text-xs"
          />
        )}
      </div>

      {/* Duration, Dispensing Quantity & Special Instructions Row */}
      <div className="mt-3 pt-3 border-t border-[var(--line-soft)] grid grid-cols-1 sm:grid-cols-12 gap-2.5 text-xs items-end">
        <div className="sm:col-span-4 flex items-center gap-1.5">
          {item.durationUnit !== 'single_dose' &&
            item.durationUnit !== 'ongoing' &&
            item.durationUnit !== 'until_date' && (
              <div className="w-20">
                <label className="block text-[10px] font-semibold text-[var(--text-muted)] mb-1">
                  Duration
                </label>
                <input
                  type="number"
                  min={1}
                  max={365}
                  disabled={disabled}
                  value={item.durationValue || ''}
                  onChange={(e) =>
                    patch({ durationValue: Number(e.target.value) || undefined })
                  }
                  placeholder={item.durationUnit === 'days' ? '3' : 'Qty'}
                  className="h-9 w-full rounded-[var(--r-control)] border border-[var(--line-soft)] text-center px-1.5 text-xs font-semibold"
                />
              </div>
            )}

          {item.durationUnit === 'until_date' && (
            <div className="flex-1">
              <label className="block text-[10px] font-semibold text-[var(--text-muted)] mb-1">
                Until Date *
              </label>
              <input
                type="date"
                disabled={disabled}
                value={item.durationUntilDate || ''}
                onChange={(e) => patch({ durationUntilDate: e.target.value })}
                className="h-9 w-full rounded-[var(--r-control)] border border-[var(--line-soft)] px-2 text-xs"
              />
            </div>
          )}

          <div className="flex-1">
            <label className="block text-[10px] font-semibold text-[var(--text-muted)] mb-1">
              Duration Mode
            </label>
            <select
              disabled={disabled}
              value={item.durationUnit}
              onChange={(e) => {
                const u = e.target.value as DurationUnit;
                patch({
                  durationUnit: u,
                  isOngoing: u === 'ongoing',
                  durationValue: u === 'single_dose' ? 1 : item.durationValue,
                });
              }}
              className="h-9 w-full rounded-[var(--r-control)] border border-[var(--line-soft)] bg-white px-2 text-xs"
            >
              {DURATION_UNITS.map((du) => (
                <option key={du} value={du}>
                  {du === 'days'
                    ? 'Days'
                    : du === 'weeks'
                    ? 'Weeks'
                    : du === 'months'
                    ? 'Months'
                    : du === 'single_dose'
                    ? 'Single Dose'
                    : du === 'ongoing'
                    ? 'Ongoing'
                    : 'Until Date'}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="sm:col-span-3">
          <label className="block text-[10px] font-semibold text-[var(--text-muted)] mb-1">
            Dispensing Qty ({item.dispensingUnit || cfg.dispensingUnit})
          </label>
          <input
            type="number"
            min={0}
            max={5000}
            disabled={disabled}
            value={item.dispensingQuantity ?? suggestedDispensing ?? ''}
            onChange={(e) =>
              patch({
                dispensingQuantity: e.target.value === '' ? undefined : Number(e.target.value),
              })
            }
            placeholder={suggestedDispensing ? String(suggestedDispensing) : 'Optional'}
            className="h-9 w-full rounded-[var(--r-control)] border border-[var(--line-soft)] px-2.5 text-xs"
          />
        </div>

        <div className="sm:col-span-5">
          <label className="block text-[10px] font-semibold text-[var(--text-muted)] mb-1">
            Medication-Specific Instructions
          </label>
          <input
            type="text"
            disabled={disabled}
            value={item.specialInstructions || ''}
            onChange={(e) => patch({ specialInstructions: e.target.value })}
            placeholder={cfg.instructionsPlaceholder}
            className="h-9 w-full rounded-[var(--r-control)] border border-[var(--line-soft)] px-2.5 text-xs"
          />
        </div>

        {(item.durationUnit === 'days' || item.durationUnit === 'weeks' || item.durationUnit === 'months') && (
          <div className="sm:col-span-12 flex flex-wrap items-center gap-1.5 pt-0.5">
            <span className="text-[10px] font-semibold text-[var(--text-muted)] uppercase tracking-wider mr-0.5">
              Quick Duration:
            </span>
            {(item.durationUnit === 'days'
              ? [3, 5, 7, 10, 14, 30]
              : item.durationUnit === 'weeks'
              ? [1, 2, 3, 4]
              : [1, 2, 3]
            ).map((val) => (
              <button
                key={val}
                type="button"
                disabled={disabled}
                onClick={() => patch({ durationValue: val, isOngoing: false })}
                className={clsx(
                  'px-2.5 py-1 rounded-[var(--r-control)] text-[10.5px] font-semibold border transition-colors cursor-pointer',
                  item.durationValue === val
                    ? 'bg-[var(--sage-100)] border-[var(--green-700)] text-[var(--green-900)]'
                    : 'bg-white border-[var(--line-soft)] text-[var(--text-muted)] hover:text-[var(--text-strong)]'
                )}
              >
                {val}{' '}
                {item.durationUnit === 'days'
                  ? val === 1
                    ? 'Day'
                    : 'Days'
                  : item.durationUnit === 'weeks'
                  ? val === 1
                    ? 'Week'
                    : 'Weeks'
                  : val === 1
                  ? 'Month'
                  : 'Months'}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Inline Item-Level Validation Errors / Warnings */}
      {(errors.length > 0 || warnings.length > 0) && (
        <div className="mt-3 space-y-1.5">
          {errors.map((err, idx) => (
            <div
              key={`${err.code}-${idx}`}
              className="flex items-start gap-1.5 text-[11px] font-medium text-red-800 bg-red-50 border border-red-200 rounded px-2.5 py-1.5"
            >
              <AlertTriangle size={13} className="shrink-0 mt-0.5 text-red-600" />
              <span>{err.message}</span>
            </div>
          ))}
          {warnings.map((warn, idx) => (
            <div
              key={`${warn.code}-${idx}`}
              className="flex items-start gap-1.5 text-[11px] font-medium text-amber-900 bg-amber-50 border border-amber-200 rounded px-2.5 py-1.5"
            >
              <AlertTriangle size={13} className="shrink-0 mt-0.5 text-amber-600" />
              <span>{warn.message}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
