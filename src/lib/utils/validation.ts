/**
 * Validation utilities for Radha Krishna HMS
 * Strictly enforces Indian mobile numbers (10 digits starting with 6-9) and valid emails.
 */

/**
 * Strips formatting, country code prefixes (+91, 91), and leading zeros from phone inputs.
 */
export function cleanIndianPhone(rawPhone?: string | null): string {
  if (!rawPhone) return '';
  let cleaned = String(rawPhone).replace(/\D/g, '');

  // Strip international Indian dialing prefix (91XXXXXXXXXX -> XXXXXXXXXX)
  if (cleaned.length === 12 && cleaned.startsWith('91')) {
    cleaned = cleaned.slice(2);
  }

  // Strip standard trunk prefix (0XXXXXXXXXX -> XXXXXXXXXX)
  if (cleaned.length === 11 && cleaned.startsWith('0')) {
    cleaned = cleaned.slice(1);
  }

  return cleaned;
}

/**
 * Validates that a phone number is an authentic 10-digit Indian mobile number.
 * Valid numbers are exactly 10 digits and begin with 6, 7, 8, or 9.
 */
export function isValidIndianPhone(phone?: string | null): boolean {
  if (!phone) return false;
  const cleaned = cleanIndianPhone(phone);
  return /^[6-9]\d{9}$/.test(cleaned);
}

/**
 * Formats a phone number for clean clinical display (e.g. "98765 43210").
 * Sanitizes stray characters or legacy bad entries.
 */
export function formatPhoneDisplay(phone?: string | null): string {
  if (!phone) return '—';
  const cleaned = cleanIndianPhone(phone);
  if (/^[6-9]\d{9}$/.test(cleaned)) {
    return `${cleaned.slice(0, 5)} ${cleaned.slice(5)}`;
  }
  // Return cleaned or trimmed original without spaces/letters if malformed
  return cleaned.slice(0, 10) || phone.trim();
}

import type { PatientGender } from '@/lib/types/database';

export const PATIENT_GENDERS: readonly PatientGender[] = ['Male', 'Female', 'Other'] as const;

/**
 * Normalizes sex / gender inputs (including shorthand M/F/O) to canonical values.
 */
export function normalizePatientGender(raw?: string | null): PatientGender | undefined {
  if (!raw) return undefined;
  const clean = raw.trim().toLowerCase();
  if (clean === 'male' || clean === 'm') return 'Male';
  if (clean === 'female' || clean === 'f') return 'Female';
  if (clean === 'other' || clean === 'o') return 'Other';
  return undefined;
}

/**
 * Validates quick patient registration fields (Name, Age, Sex — no mobile or token required).
 */
export function validateQuickPatientInput(
  rawName: string,
  rawAge: string | number,
  rawGender?: string | null
):
  | { valid: true; name: string; age: number; gender: PatientGender }
  | { valid: false; errors: Record<string, string>; firstMessage: string } {
  const errors: Record<string, string> = {};
  const name = rawName.trim();
  if (!name) {
    errors.name = 'Patient name is required.';
  } else if (name.length < 2) {
    errors.name = 'Enter at least 2 characters for patient name.';
  }

  const ageStr = String(rawAge ?? '').trim();
  const parsedAge = Number(ageStr);
  if (
    !ageStr ||
    !Number.isFinite(parsedAge) ||
    parsedAge < 0 ||
    parsedAge > 120 ||
    !Number.isInteger(parsedAge)
  ) {
    errors.age = 'Enter valid age (0–120).';
  }

  const normalizedGender = normalizePatientGender(rawGender);
  if (!normalizedGender) {
    errors.gender = 'Select Sex (Male, Female, or Other).';
  }

  if (Object.keys(errors).length > 0) {
    return {
      valid: false,
      errors,
      firstMessage: Object.values(errors)[0],
    };
  }

  return {
    valid: true,
    name,
    age: parsedAge,
    gender: normalizedGender!,
  };
}

/**
 * Validates email addresses against standard RFC-compliant patterns.
 */
export function isValidEmail(email?: string | null): boolean {
  if (!email) return false;
  const trimmed = email.trim().toLowerCase();
  // Standard RFC 5322 simplified regex
  const emailRegex = /^[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(?:\.[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)+$/;
  return emailRegex.test(trimmed);
}

