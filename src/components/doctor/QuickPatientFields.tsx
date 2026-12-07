'use client';

import { Calendar, UserPlus } from 'lucide-react';
import { clsx } from 'clsx';
import { Button } from '@/components/ui';
import { PATIENT_GENDERS } from '@/lib/utils/validation';
import type { PatientGender } from '@/lib/types/database';

interface QuickPatientFieldsProps {
  name: string;
  age: string;
  gender: PatientGender | '';
  autoDateLabel: string;
  errors?: Record<string, string>;
  disabled?: boolean;
  onNameChange: (val: string) => void;
  onAgeChange: (val: string) => void;
  onGenderChange: (val: PatientGender) => void;
  onSubmit?: () => void;
  submitLabel?: string;
  submitting?: boolean;
}

/**
 * Compact patient registration fields for Doctor Portal (Name, Age, Sex + Auto Date;
 * intentionally omits mobile number and token inputs).
 */
export function QuickPatientFields({
  name,
  age,
  gender,
  autoDateLabel,
  errors = {},
  disabled = false,
  onNameChange,
  onAgeChange,
  onGenderChange,
  onSubmit,
  submitLabel = 'Register & Prescribe',
  submitting = false,
}: QuickPatientFieldsProps) {
  function handleKeyDown(e: React.KeyboardEvent) {
    if (e.key === 'Enter' && onSubmit && !submitting && !disabled) {
      e.preventDefault();
      onSubmit();
    }
  }

  return (
    <div className="space-y-2.5 text-xs">
      <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end">
        {/* Patient Name */}
        <div className="sm:col-span-6 lg:col-span-4 min-w-0">
          <label
            htmlFor="doc-quick-name"
            className="block text-[11px] font-bold text-[var(--text-strong)] mb-1"
          >
            Patient Name *
          </label>
          <input
            id="doc-quick-name"
            type="text"
            disabled={disabled || submitting}
            value={name}
            onChange={(e) => onNameChange(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Full name"
            className={clsx(
              'h-11 sm:h-9 w-full rounded-[var(--r-control)] border bg-white px-3 text-base sm:text-xs font-semibold focus:outline-none focus:border-[var(--green-600)]',
              errors.name ? 'border-red-400 bg-red-50/40' : 'border-[var(--line-soft)]'
            )}
          />
        </div>

        {/* Age */}
        <div className="sm:col-span-3 lg:col-span-2 min-w-0">
          <label
            htmlFor="doc-quick-age"
            className="block text-[11px] font-bold text-[var(--text-strong)] mb-1"
          >
            Age (Yrs) *
          </label>
          <input
            id="doc-quick-age"
            type="number"
            min={0}
            max={120}
            inputMode="numeric"
            disabled={disabled || submitting}
            value={age}
            onChange={(e) => onAgeChange(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Yrs"
            className={clsx(
              'h-11 sm:h-9 w-full rounded-[var(--r-control)] border bg-white px-2.5 text-base sm:text-xs font-semibold tabular-nums focus:outline-none focus:border-[var(--green-600)]',
              errors.age ? 'border-red-400 bg-red-50/40' : 'border-[var(--line-soft)]'
            )}
          />
        </div>

        {/* Sex */}
        <div className="sm:col-span-7 lg:col-span-4 min-w-0">
          <span className="block text-[11px] font-bold text-[var(--text-strong)] mb-1">
            Sex *
          </span>
          <div className="grid grid-cols-3 gap-1">
            {PATIENT_GENDERS.map((g) => (
              <button
                key={g}
                type="button"
                disabled={disabled || submitting}
                onClick={() => onGenderChange(g)}
                className={clsx(
                  'h-11 sm:h-9 rounded-[var(--r-control)] border text-xs font-semibold cursor-pointer transition-colors px-1.5',
                  gender === g
                    ? 'bg-[var(--green-900)] border-[var(--green-900)] text-white'
                    : errors.gender
                    ? 'bg-red-50/40 border-red-400 text-[var(--text-strong)]'
                    : 'bg-white border-[var(--line-soft)] text-[var(--text-body)] hover:border-[var(--green-600)]'
                )}
              >
                {g}
              </button>
            ))}
          </div>
        </div>

        {/* Auto Date */}
        <div className="sm:col-span-5 lg:col-span-2 min-w-0">
          <span className="block text-[11px] font-bold text-[var(--text-muted)] mb-1">
            Date (Auto)
          </span>
          <div className="h-11 sm:h-9 px-2.5 rounded-[var(--r-control)] border border-[var(--line-soft)] bg-[var(--bg-tile)] flex items-center gap-1.5 text-xs font-semibold text-[var(--text-strong)] truncate">
            <Calendar size={13} className="text-[var(--green-700)] shrink-0" />
            <span className="truncate">{autoDateLabel || 'Today'}</span>
          </div>
        </div>
      </div>

      {(errors.name || errors.age || errors.gender || onSubmit) && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-0.5">
          <div>
            {(errors.name || errors.age || errors.gender) ? (
              <p className="text-[11px] font-semibold text-red-700">
                {errors.name || errors.age || errors.gender}
              </p>
            ) : (
              <p className="text-[11px] text-[var(--text-muted)]">
                UHID (H-XXXX) and visit date are generated automatically.
              </p>
            )}
          </div>

          {onSubmit && (
            <Button
              type="button"
              size="sm"
              variant="primary"
              icon={<UserPlus size={14} />}
              loading={submitting}
              disabled={disabled || submitting}
              onClick={onSubmit}
              className="h-10 sm:h-9 w-full sm:w-auto shrink-0 justify-center"
            >
              {submitLabel}
            </Button>
          )}
        </div>
      )}
    </div>
  );
}
