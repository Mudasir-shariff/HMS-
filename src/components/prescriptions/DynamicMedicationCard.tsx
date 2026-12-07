'use client';

import { useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Check,
  CheckCircle2,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import { clsx } from 'clsx';
import {
  CATEGORY_CONFIG,
  getAvailableRoutesForItem,
  getCategoryConfig,
} from '@/lib/prescriptions/category-config';
import {
  CLINIC_DOSAGE_FORM_CATEGORIES,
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
  showErrors?: boolean;
  disabled?: boolean;
  onChange: (updated: StructuredMedicationItem) => void;
  onMoveUp: () => void;
  onMoveDown: () => void;
  onRemove: () => void;
}

const FOOD_LABELS: Record<StructuredFoodRelation, string> = {
  before_food: 'Before Food',
  after_food: 'After Food',
  with_food: 'With Food',
  empty_stomach: 'Empty Stomach',
  independent: 'Any Time',
  custom: 'Custom',
  not_applicable: 'N/A',
};

const COMPACT_FOOD_ORDER: StructuredFoodRelation[] = [
  'before_food',
  'after_food',
  'with_food',
  'empty_stomach',
];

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
  showErrors = false,
  disabled = false,
  onChange,
  onMoveUp,
  onMoveDown,
  onRemove,
}: DynamicMedicationCardProps) {
  const [showMore, setShowMore] = useState(false);
  const cfg = getCategoryConfig(item.dosageForm);
  const availableRoutes = getAvailableRoutesForItem(item);
  const errors = issues.filter((i) => i.severity === 'error');
  const warnings = issues.filter((i) => i.severity === 'warning');

  function patch(partial: Partial<StructuredMedicationItem>) {
    const next: StructuredMedicationItem = { ...item, ...partial };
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
      foodRelation: nextCfg.supportsFoodTiming ? ('' as StructuredFoodRelation) : 'not_applicable',
      laterality: nextCfg.requiresLaterality ? ('' as LateralityOption) : 'not_applicable',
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

  function toggleDailySlot(slotKey: 'morning' | 'afternoon' | 'evening' | 'night') {
    const switchingFromOther = item.frequencyType !== 'daily_slots';
    patch({
      frequencyType: 'daily_slots',
      durationUnit: item.durationUnit === 'single_dose' ? cfg.defaultDurationUnit : item.durationUnit,
      durationValue: item.durationUnit === 'single_dose' ? undefined : item.durationValue,
      [slotKey]: switchingFromOther ? true : !item[slotKey],
    } as Partial<StructuredMedicationItem>);
  }

  const quickDoses =
    item.dosageForm === 'tablet' || item.dosageForm === 'capsule'
      ? ['0.5', '1', '2']
      : item.dosageForm === 'syrup' || item.dosageForm === 'oral_suspension'
      ? ['2.5', '5', '10', '15']
      : ['1', '2'];

  const allAllowedFood = item.allowedFoodRelations || cfg.allowedFoodRelations;
  const visibleFoodOptions = useMemoFilterFood(allAllowedFood, item.foodRelation);

  const missingDuration =
    cfg.requiresDuration &&
    item.frequencyType !== 'single_dose' &&
    item.frequencyType !== 'as_needed' &&
    item.durationUnit !== 'single_dose' &&
    item.durationUnit !== 'ongoing' &&
    !item.isOngoing &&
    item.durationUnit !== 'until_date' &&
    !item.durationValue;

  return (
    <div
      className={clsx(
        'bg-white rounded-[var(--r-tile)] p-2.5 sm:p-3 border transition-all text-xs',
        showErrors && errors.length > 0
          ? 'border-red-300 ring-1 ring-red-200'
          : warnings.length > 0
          ? 'border-amber-300'
          : 'border-[var(--line-soft)] hover:border-[var(--line-strong)]'
      )}
    >
      {/* Compact Header Line */}
      <div className="flex items-start sm:items-center justify-between gap-2 pb-2 border-b border-[var(--line-soft)]">
        <div className="flex-1 min-w-0 flex items-baseline gap-1.5 flex-wrap">
          <span className="text-[11px] font-bold text-[var(--text-muted)] tabular-nums">#{index + 1}</span>
          <p className="text-xs sm:text-[13px] font-bold text-[var(--text-strong)] break-words leading-snug">
            {item.displayName}
          </p>
          <span className="text-[10px] uppercase font-bold px-1.5 py-0.5 rounded bg-[var(--sage-100)] text-[var(--green-900)] shrink-0">
            {cfg.shortLabel}
          </span>
          {availableRoutes.length === 1 && item.route && (
            <span className="text-[10px] text-[var(--text-muted)] font-medium">
              · {item.route}
            </span>
          )}
          {item.isCustom && (
            <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-purple-100 text-purple-800">
              Custom
            </span>
          )}
          {item.needsReview && (
            <button
              type="button"
              disabled={disabled}
              onClick={() => patch({ needsReview: false })}
              className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 border border-amber-300 hover:bg-amber-200 cursor-pointer"
            >
              <CheckCircle2 size={10} />
              Review
            </button>
          )}
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => setShowMore((v) => !v)}
            className={clsx(
              'h-8 w-8 sm:h-7 sm:w-auto sm:px-2 inline-flex items-center justify-center gap-1 rounded-[var(--r-control)] border text-[10.5px] font-semibold cursor-pointer transition-colors',
              showMore
                ? 'bg-[var(--sage-100)] border-[var(--green-700)] text-[var(--green-900)]'
                : 'border-[var(--line-soft)] text-[var(--text-muted)] hover:bg-[var(--bg-tile)]'
            )}
            aria-label={showMore ? 'Hide options' : 'More options'}
            title="More options (route, unit, dilution, clock schedule, note)"
          >
            <SlidersHorizontal size={12} />
            <span className="hidden sm:inline">{showMore ? 'Less' : 'More'}</span>
          </button>
          <button
            type="button"
            disabled={disabled || index === 0}
            onClick={onMoveUp}
            aria-label="Move medication up"
            className="h-8 w-8 sm:h-7 sm:w-7 flex items-center justify-center rounded-[var(--r-control)] border border-[var(--line-soft)] text-[var(--text-muted)] hover:bg-[var(--bg-tile)] disabled:opacity-30 cursor-pointer"
          >
            <ArrowUp size={12} />
          </button>
          <button
            type="button"
            disabled={disabled || index === total - 1}
            onClick={onMoveDown}
            aria-label="Move medication down"
            className="h-8 w-8 sm:h-7 sm:w-7 flex items-center justify-center rounded-[var(--r-control)] border border-[var(--line-soft)] text-[var(--text-muted)] hover:bg-[var(--bg-tile)] disabled:opacity-30 cursor-pointer"
          >
            <ArrowDown size={12} />
          </button>
          <button
            type="button"
            disabled={disabled}
            onClick={onRemove}
            aria-label={`Remove ${item.displayName}`}
            className="h-8 w-8 sm:h-7 sm:w-7 flex items-center justify-center rounded-full bg-[var(--danger-bg)] text-[var(--danger)] hover:brightness-95 disabled:opacity-30 cursor-pointer"
          >
            <X size={13} />
          </button>
        </div>
      </div>

      {/* Primary Row 1: Dose · Timing · Food (Stacked cleanly on mobile, inline on sm+) */}
      <div className="pt-2 space-y-2 sm:space-y-0 sm:flex sm:flex-wrap sm:items-center sm:gap-x-3 sm:gap-y-2">
        {/* Dose */}
        <div className="flex flex-wrap items-center gap-1.5 sm:gap-1">
          <span className="text-[11px] sm:text-[10.5px] font-semibold text-[var(--text-muted)]">Dose:</span>
          {quickDoses.map((qd) => (
            <button
              key={qd}
              type="button"
              disabled={disabled}
              onClick={() => patch({ prescribedDose: qd })}
              className={clsx(
                'px-2.5 py-1.5 sm:px-2 sm:py-1 min-h-[32px] sm:min-h-0 rounded border text-xs sm:text-[11px] font-semibold cursor-pointer transition-colors',
                item.prescribedDose === qd
                  ? 'bg-[var(--green-900)] border-[var(--green-900)] text-white'
                  : 'bg-[var(--bg-tile)] border-[var(--line-soft)] text-[var(--text-body)] hover:border-[var(--green-600)]'
              )}
            >
              {qd === '0.5' ? '½' : qd}
            </button>
          ))}
          <input
            type="text"
            disabled={disabled}
            value={item.prescribedDose}
            onChange={(e) => patch({ prescribedDose: e.target.value })}
            placeholder="Qty"
            aria-label={cfg.doseLabel}
            className={clsx(
              'h-8 sm:h-7 w-14 sm:w-12 rounded border text-center px-1 text-base sm:text-xs font-semibold bg-white',
              showErrors && !item.prescribedDose?.trim() ? 'border-red-400 bg-red-50/40' : 'border-[var(--line-soft)]'
            )}
          />
          <select
            disabled={disabled}
            value={item.doseUnit}
            onChange={(e) => patch({ doseUnit: e.target.value })}
            aria-label="Dose unit"
            className="h-8 sm:h-7 rounded border border-[var(--line-soft)] bg-white px-1.5 sm:px-1 text-base sm:text-[11px] text-[var(--text-muted)] max-w-full"
          >
            {cfg.allowedDoseUnits.map((u) => (
              <option key={u} value={u}>
                {u}
              </option>
            ))}
          </select>
        </div>

        {/* Timing: Morning / Afternoon / Evening / Night / STAT / PRN */}
        <div className="flex items-center gap-1.5 sm:gap-1 flex-wrap">
          <span className="text-[11px] sm:text-[10.5px] font-semibold text-[var(--text-muted)]">When:</span>
          {(
            [
              { key: 'morning', label: 'Morning' },
              { key: 'afternoon', label: 'Afternoon' },
              { key: 'evening', label: 'Evening' },
              { key: 'night', label: 'Night' },
            ] as const
          ).map((slot) => {
            const active = item.frequencyType === 'daily_slots' && item[slot.key];
            return (
              <button
                key={slot.key}
                type="button"
                disabled={disabled}
                aria-pressed={active}
                onClick={() => toggleDailySlot(slot.key)}
                className={clsx(
                  'px-2.5 py-1.5 sm:px-2 sm:py-1 min-h-[32px] sm:min-h-0 rounded border text-xs sm:text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer transition-colors',
                  active
                    ? 'bg-[var(--green-900)] border-[var(--green-900)] text-white'
                    : 'bg-white border-[var(--line-soft)] text-[var(--text-body)] hover:border-[var(--green-600)]'
                )}
              >
                {active && <Check size={10} />}
                <span>{slot.label}</span>
              </button>
            );
          })}

          <button
            type="button"
            disabled={disabled}
            onClick={() =>
              handleFrequencyTypeChange(item.frequencyType === 'single_dose' ? 'daily_slots' : 'single_dose')
            }
            className={clsx(
              'px-2.5 py-1.5 sm:px-2 sm:py-1 min-h-[32px] sm:min-h-0 rounded border text-xs sm:text-[11px] font-semibold cursor-pointer transition-colors',
              item.frequencyType === 'single_dose'
                ? 'bg-[var(--green-900)] border-[var(--green-900)] text-white'
                : 'bg-[var(--bg-tile)] border-[var(--line-soft)] text-[var(--text-muted)] hover:border-[var(--green-600)]'
            )}
          >
            STAT
          </button>

          <button
            type="button"
            disabled={disabled}
            onClick={() =>
              handleFrequencyTypeChange(item.frequencyType === 'as_needed' ? 'daily_slots' : 'as_needed')
            }
            className={clsx(
              'px-2.5 py-1.5 sm:px-2 sm:py-1 min-h-[32px] sm:min-h-0 rounded border text-xs sm:text-[11px] font-semibold cursor-pointer transition-colors',
              item.frequencyType === 'as_needed'
                ? 'bg-[var(--green-900)] border-[var(--green-900)] text-white'
                : 'bg-[var(--bg-tile)] border-[var(--line-soft)] text-[var(--text-muted)] hover:border-[var(--green-600)]'
            )}
          >
            PRN
          </button>
        </div>

        {/* Food Timing (1-Click Pills, Hidden When Not Applicable) */}
        {cfg.supportsFoodTiming && (
          <div className="flex items-center gap-1.5 sm:gap-1 flex-wrap">
            <span className="text-[11px] sm:text-[10.5px] font-semibold text-[var(--text-muted)]">Food:</span>
            {visibleFoodOptions.map((fr) => (
              <button
                key={fr}
                type="button"
                disabled={disabled}
                onClick={() => patch({ foodRelation: fr })}
                className={clsx(
                  'px-2.5 py-1.5 sm:px-2 sm:py-1 min-h-[32px] sm:min-h-0 rounded border text-xs sm:text-[11px] font-semibold cursor-pointer transition-colors',
                  item.foodRelation === fr
                    ? 'bg-[var(--sage-100)] border-[var(--green-700)] text-[var(--green-900)]'
                    : showErrors && !item.foodRelation
                    ? 'bg-red-50/40 border-red-300 text-[var(--text-body)]'
                    : 'bg-white border-[var(--line-soft)] text-[var(--text-muted)] hover:border-[var(--green-600)]'
                )}
              >
                {FOOD_LABELS[fr]}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Primary Row 2: Duration · Multi-Route Pills · Required Inline Details */}
      <div className="pt-2 space-y-2 sm:space-y-0 sm:flex sm:flex-wrap sm:items-center sm:gap-x-3 sm:gap-y-2">
        {/* Duration quick chips */}
        {item.frequencyType !== 'single_dose' &&
          item.durationUnit !== 'single_dose' &&
          item.durationUnit !== 'ongoing' &&
          !item.isOngoing &&
          item.durationUnit !== 'until_date' && (
            <div className="flex items-center gap-1.5 sm:gap-1 flex-wrap">
              <span className="text-[11px] sm:text-[10.5px] font-semibold text-[var(--text-muted)]">Days:</span>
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
                    'px-2.5 py-1.5 sm:px-2 sm:py-1 min-h-[32px] sm:min-h-0 rounded border text-xs sm:text-[11px] font-semibold cursor-pointer transition-colors',
                    item.durationValue === val
                      ? 'bg-[var(--sage-100)] border-[var(--green-700)] text-[var(--green-900)]'
                      : 'bg-white border-[var(--line-soft)] text-[var(--text-muted)] hover:border-[var(--green-600)]'
                  )}
                >
                  {val}
                  {item.durationUnit === 'days' ? 'd' : item.durationUnit === 'weeks' ? 'w' : 'm'}
                </button>
              ))}
              <input
                type="number"
                min={1}
                max={365}
                disabled={disabled}
                value={item.durationValue || ''}
                onChange={(e) => patch({ durationValue: Number(e.target.value) || undefined })}
                placeholder="3"
                aria-label="Duration value"
                className={clsx(
                  'h-8 sm:h-7 w-14 sm:w-12 rounded border text-center px-1 text-base sm:text-xs font-semibold bg-white',
                  showErrors && missingDuration ? 'border-red-400 bg-red-50/40' : 'border-[var(--line-soft)]'
                )}
              />
              <span className="text-[11px] sm:text-[10.5px] text-[var(--text-muted)]">{item.durationUnit}</span>
            </div>
          )}

        {/* Route selector ONLY shown inline when >1 route is possible */}
        {availableRoutes.length > 1 && (
          <div className="flex items-center gap-1.5 sm:gap-1 flex-wrap">
            <span className="text-[11px] sm:text-[10.5px] font-semibold text-[var(--text-muted)]">Route:</span>
            {availableRoutes.length <= 4 ? (
              availableRoutes.map((r) => (
                <button
                  key={r}
                  type="button"
                  disabled={disabled}
                  onClick={() => patch({ route: r })}
                  className={clsx(
                    'px-2.5 py-1.5 sm:px-2 sm:py-1 min-h-[32px] sm:min-h-0 rounded border text-xs sm:text-[11px] font-semibold cursor-pointer transition-colors',
                    item.route === r
                      ? 'bg-[var(--green-900)] border-[var(--green-900)] text-white'
                      : showErrors && !item.route
                      ? 'bg-red-50/40 border-red-400 text-[var(--text-strong)]'
                      : 'bg-white border-[var(--line-soft)] text-[var(--text-body)] hover:border-[var(--green-600)]'
                  )}
                >
                  {r}
                </button>
              ))
            ) : (
              <select
                disabled={disabled}
                value={item.route}
                onChange={(e) => patch({ route: e.target.value })}
                className={clsx(
                  'h-9 sm:h-7 w-full sm:w-auto max-w-full rounded border px-2 text-base sm:text-xs font-semibold bg-white',
                  showErrors && !item.route ? 'border-red-400 bg-red-50/40' : 'border-[var(--line-soft)]'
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
        )}

        {/* Inline Injection Strength ONLY when missing */}
        {cfg.requiresStrengthField && !item.strengthValue?.trim() && (
          <div className="flex items-center gap-1.5 flex-wrap">
            <span className="text-[11px] sm:text-[10.5px] font-semibold text-[var(--text-muted)]">Strength *:</span>
            <input
              type="text"
              disabled={disabled}
              value={item.strengthValue || ''}
              onChange={(e) => patch({ strengthValue: e.target.value })}
              placeholder="e.g. 75"
              className="h-8 sm:h-7 w-20 sm:w-16 rounded border border-[var(--line-soft)] bg-white px-2 text-base sm:text-xs"
            />
            <input
              type="text"
              disabled={disabled}
              value={item.strengthUnit || ''}
              onChange={(e) => patch({ strengthUnit: e.target.value })}
              placeholder="mg"
              className="h-8 sm:h-7 w-16 sm:w-14 rounded border border-[var(--line-soft)] bg-white px-2 text-base sm:text-xs"
            />
          </div>
        )}

        {/* Inline Sachet Preparation + 1-click ORS helper */}
        {cfg.requiresPreparationInstructions && (
          <div className="flex items-center gap-1.5 flex-wrap w-full sm:w-auto sm:flex-1 sm:min-w-[220px]">
            <span className="text-[11px] sm:text-[10.5px] font-semibold text-[var(--text-muted)]">Prep:</span>
            <input
              type="text"
              disabled={disabled}
              value={item.preparationInstructions || ''}
              onChange={(e) => patch({ preparationInstructions: e.target.value })}
              placeholder="Dissolve 1 sachet in 1L water"
              className={clsx(
                'h-9 sm:h-7 flex-1 min-w-0 w-full sm:w-auto rounded border bg-white px-2 text-base sm:text-xs',
                showErrors && !item.preparationInstructions?.trim()
                  ? 'border-red-400 bg-red-50/40'
                  : 'border-[var(--line-soft)]'
              )}
            />
            {!item.preparationInstructions?.trim() && (
              <button
                type="button"
                disabled={disabled}
                onClick={() => patch({ preparationInstructions: 'Dissolve 1 sachet in 1L clean water' })}
                className="px-2.5 py-1 sm:px-2 sm:py-0.5 rounded bg-[var(--bg-tile)] border border-[var(--line-soft)] text-xs sm:text-[10.5px] font-semibold text-[var(--text-body)] hover:border-[var(--green-600)] cursor-pointer shrink-0"
              >
                Use 1L water
              </button>
            )}
          </div>
        )}
      </div>

      {/* Contextual Schedule Inputs (Only visible when PRN / Interval / Specific / Custom / Until Date is active) */}
      {item.frequencyType === 'interval' && (
        <div className="mt-2 pt-2 border-t border-[var(--line-soft)] flex items-center gap-2 flex-wrap">
          <span>Every</span>
          <input
            type="number"
            min={1}
            max={168}
            disabled={disabled}
            value={item.intervalHours || ''}
            onChange={(e) => patch({ intervalHours: Number(e.target.value) || undefined })}
            placeholder="8"
            className="h-9 sm:h-7 w-16 sm:w-14 rounded border border-[var(--line-soft)] text-center px-1 text-base sm:text-xs font-semibold bg-white"
          />
          <span>hours</span>
          {[6, 8, 12, 24].map((h) => (
            <button
              key={h}
              type="button"
              disabled={disabled}
              onClick={() => patch({ intervalHours: h })}
              className={clsx(
                'px-2.5 py-1 sm:px-2 sm:py-0.5 rounded border text-xs sm:text-[11px] font-semibold cursor-pointer',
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
        <div className="mt-2 pt-2 border-t border-[var(--line-soft)] flex flex-col sm:flex-row sm:items-center gap-1.5 sm:gap-2">
          <span className="text-[var(--text-muted)] shrink-0">Clock times:</span>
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
            className="h-9 sm:h-7 w-full sm:flex-1 min-w-0 rounded border border-[var(--line-soft)] bg-white px-2 text-base sm:text-xs"
          />
        </div>
      )}

      {item.frequencyType === 'as_needed' && (
        <div className="mt-2 pt-2 border-t border-[var(--line-soft)] grid grid-cols-1 sm:grid-cols-2 gap-2">
          <input
            type="text"
            disabled={disabled}
            value={item.prnIndication || ''}
            onChange={(e) => patch({ prnIndication: e.target.value })}
            placeholder="PRN reason * (e.g. Fever >100°F or severe pain)"
            className={clsx(
              'h-9 sm:h-7 w-full min-w-0 rounded border bg-white px-2 text-base sm:text-xs',
              showErrors && !item.prnIndication?.trim() ? 'border-red-400 bg-red-50/40' : 'border-[var(--line-soft)]'
            )}
          />
          <input
            type="text"
            disabled={disabled}
            value={item.prnMaxDaily || ''}
            onChange={(e) => patch({ prnMaxDaily: e.target.value })}
            placeholder="Max daily limit * (e.g. Max 3 doses/24h)"
            className={clsx(
              'h-9 sm:h-7 w-full min-w-0 rounded border bg-white px-2 text-base sm:text-xs',
              showErrors && !item.prnMaxDaily?.trim() ? 'border-red-400 bg-red-50/40' : 'border-[var(--line-soft)]'
            )}
          />
        </div>
      )}

      {item.frequencyType === 'custom' && (
        <div className="mt-2 pt-2 border-t border-[var(--line-soft)]">
          <input
            type="text"
            disabled={disabled}
            value={item.customFrequencyText || ''}
            onChange={(e) => patch({ customFrequencyText: e.target.value })}
            placeholder="Custom schedule * (e.g. Alternate days at bedtime)"
            className="h-9 sm:h-7 w-full min-w-0 rounded border border-[var(--line-soft)] bg-white px-2 text-base sm:text-xs"
          />
        </div>
      )}

      {item.foodRelation === 'custom' && (
        <div className="mt-2 pt-2 border-t border-[var(--line-soft)]">
          <input
            type="text"
            disabled={disabled}
            value={item.foodCustomInstruction || ''}
            onChange={(e) => patch({ foodCustomInstruction: e.target.value })}
            placeholder="Custom food instruction *"
            className="h-9 sm:h-7 w-full min-w-0 rounded border border-[var(--line-soft)] bg-white px-2 text-base sm:text-xs"
          />
        </div>
      )}

      {item.durationUnit === 'until_date' && (
        <div className="mt-2 pt-2 border-t border-[var(--line-soft)] flex items-center gap-2 flex-wrap">
          <span className="text-[var(--text-muted)]">Until date *:</span>
          <input
            type="date"
            disabled={disabled}
            value={item.durationUntilDate || ''}
            onChange={(e) => patch({ durationUntilDate: e.target.value })}
            className="h-9 sm:h-7 rounded border border-[var(--line-soft)] bg-white px-2 text-base sm:text-xs"
          />
        </div>
      )}

      {/* Legacy-safe optional fields if editing a historical item with laterality/site */}
      {cfg.requiresLaterality && (
        <div className="mt-2 pt-2 border-t border-[var(--line-soft)] flex items-center gap-2">
          <span className="text-[var(--text-muted)]">Side *:</span>
          <select
            disabled={disabled}
            value={item.laterality || ''}
            onChange={(e) => patch({ laterality: e.target.value as LateralityOption })}
            className="h-9 sm:h-7 rounded border border-[var(--line-soft)] bg-white px-2 text-base sm:text-xs"
          >
            <option value="">Select...</option>
            <option value="left">Left</option>
            <option value="right">Right</option>
            <option value="both">Both</option>
          </select>
        </div>
      )}

      {/* Optional Advanced Controls (Hidden Behind "More" Toggle) */}
      {showMore && (
        <div className="mt-2.5 pt-2.5 border-t border-dashed border-[var(--line-soft)] grid grid-cols-1 sm:grid-cols-3 gap-2 bg-[var(--bg-tile)]/60 p-2 rounded">
          {item.isCustom && (
            <div>
              <label className="block text-[10px] font-semibold text-[var(--text-muted)] mb-0.5">Dosage Form</label>
              <select
                disabled={disabled}
                value={item.dosageForm}
                onChange={(e) => handleDosageFormChange(e.target.value as DosageFormCategory)}
                className="h-9 sm:h-7 w-full rounded border border-[var(--line-soft)] bg-white px-2 text-base sm:text-xs"
              >
                {(CLINIC_DOSAGE_FORM_CATEGORIES.includes(item.dosageForm)
                  ? CLINIC_DOSAGE_FORM_CATEGORIES
                  : [...CLINIC_DOSAGE_FORM_CATEGORIES, item.dosageForm]
                ).map((c) => (
                  <option key={c} value={c}>
                    {CATEGORY_CONFIG[c].label}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div>
            <label className="block text-[10px] font-semibold text-[var(--text-muted)] mb-0.5">Schedule Mode</label>
            <select
              disabled={disabled}
              value={item.frequencyType}
              onChange={(e) => handleFrequencyTypeChange(e.target.value as FrequencyType)}
              className="h-9 sm:h-7 w-full rounded border border-[var(--line-soft)] bg-white px-2 text-base sm:text-xs"
            >
              {FREQUENCY_TYPES.map((ft) => (
                <option key={ft} value={ft}>
                  {FREQ_MODE_LABELS[ft]}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[10px] font-semibold text-[var(--text-muted)] mb-0.5">Duration Unit</label>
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
              className="h-9 sm:h-7 w-full rounded border border-[var(--line-soft)] bg-white px-2 text-base sm:text-xs"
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

          {cfg.supportsFoodTiming && (
            <div>
              <label className="block text-[10px] font-semibold text-[var(--text-muted)] mb-0.5">Food Timing</label>
              <select
                disabled={disabled}
                value={item.foodRelation || ''}
                onChange={(e) => patch({ foodRelation: e.target.value as StructuredFoodRelation })}
                className="h-9 sm:h-7 w-full rounded border border-[var(--line-soft)] bg-white px-2 text-base sm:text-xs"
              >
                <option value="">Select...</option>
                {allAllowedFood.map((fr) => (
                  <option key={fr} value={fr}>
                    {FOOD_LABELS[fr]}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div>
            <label className="block text-[10px] font-semibold text-[var(--text-muted)] mb-0.5">
              Dispensing Qty ({item.dispensingUnit || cfg.dispensingUnit})
            </label>
            <input
              type="number"
              min={0}
              max={5000}
              disabled={disabled}
              value={item.dispensingQuantity ?? ''}
              onChange={(e) =>
                patch({
                  dispensingQuantity: e.target.value === '' ? undefined : Number(e.target.value),
                })
              }
              placeholder="Auto"
              className="h-9 sm:h-7 w-full rounded border border-[var(--line-soft)] bg-white px-2 text-base sm:text-xs"
            />
          </div>

          {item.dosageForm === 'injection' && (
            <div>
              <label className="block text-[10px] font-semibold text-[var(--text-muted)] mb-0.5">
                Dilution / Volume (optional)
              </label>
              <div className="flex gap-1">
                <input
                  type="text"
                  disabled={disabled}
                  value={item.volumeValue || ''}
                  onChange={(e) => patch({ volumeValue: e.target.value })}
                  placeholder="100"
                  className="h-9 sm:h-7 w-1/2 rounded border border-[var(--line-soft)] bg-white px-2 text-base sm:text-xs"
                />
                <input
                  type="text"
                  disabled={disabled}
                  value={item.volumeUnit || ''}
                  onChange={(e) => patch({ volumeUnit: e.target.value })}
                  placeholder="ml NS"
                  className="h-9 sm:h-7 w-1/2 rounded border border-[var(--line-soft)] bg-white px-2 text-base sm:text-xs"
                />
              </div>
            </div>
          )}

          <div className="sm:col-span-2">
            <label className="block text-[10px] font-semibold text-[var(--text-muted)] mb-0.5">
              Medication Instructions (Optional)
            </label>
            <input
              type="text"
              disabled={disabled}
              value={item.specialInstructions || ''}
              onChange={(e) => patch({ specialInstructions: e.target.value })}
              placeholder={cfg.instructionsPlaceholder}
              className="h-9 sm:h-7 w-full rounded border border-[var(--line-soft)] bg-white px-2 text-base sm:text-xs"
            />
          </div>
        </div>
      )}

      {/* Warnings (immediate) & Validation Errors (shown only after user submits) */}
      {((showErrors && errors.length > 0) || warnings.length > 0) && (
        <div className="mt-2 space-y-1">
          {showErrors &&
            errors.map((err, idx) => (
              <div
                key={`${err.code}-${idx}`}
                className="flex items-center gap-1.5 text-[11px] font-medium text-red-800 bg-red-50 border border-red-200 rounded px-2 py-1"
              >
                <AlertTriangle size={12} className="shrink-0 text-red-600" />
                <span>{err.message}</span>
              </div>
            ))}
          {warnings.map((warn, idx) => (
            <div
              key={`${warn.code}-${idx}`}
              className="flex items-center gap-1.5 text-[11px] font-medium text-amber-900 bg-amber-50 border border-amber-200 rounded px-2 py-1"
            >
              <AlertTriangle size={12} className="shrink-0 text-amber-600" />
              <span>{warn.message}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function useMemoFilterFood(
  allowed: StructuredFoodRelation[],
  current?: StructuredFoodRelation
): StructuredFoodRelation[] {
  const core = COMPACT_FOOD_ORDER.filter((f) => allowed.includes(f));
  const list = core.length > 0 ? core : [...allowed];
  if (current && current !== 'not_applicable' && !list.includes(current) && allowed.includes(current)) {
    return [...list, current];
  }
  return list;
}
