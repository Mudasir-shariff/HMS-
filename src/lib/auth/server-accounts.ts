import { timingSafeEqual } from 'node:crypto';
import type { UserRole } from '@/lib/types/database';
import { SINGLE_LOGIN_IDS } from './roles';

export interface FixedAccountDefinition {
  id: string;
  username: string;
  fullName: string;
  role: UserRole;
  doctorId?: string;
  specialization?: string;
  consultationRoom?: string;
}

interface InternalFixedAccount extends FixedAccountDefinition {
  password: string;
}

const FIXED_ACCOUNTS: InternalFixedAccount[] = [
  {
    id: SINGLE_LOGIN_IDS.RECEPTIONIST,
    username: 'RKHOSPITAL',
    password: process.env.HMS_RECEPTION_PASSWORD || 'RK@26-1203',
    fullName: 'RK Hospital Reception',
    role: 'receptionist',
  },
  {
    id: SINGLE_LOGIN_IDS.DOCTOR,
    username: 'Doctor@RK',
    password: process.env.HMS_DOCTOR_PASSWORD || 'RK@1243',
    fullName: 'Dr. Pruthveesh .R',
    role: 'doctor',
    doctorId: SINGLE_LOGIN_IDS.DOCTOR,
    specialization: 'Trauma & Joint Replacement Surgeon',
    consultationRoom: 'OPD Room 1',
  },
];

function safeCompare(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) {
    return false;
  }
  return timingSafeEqual(bufA, bufB);
}

export interface FixedAccountMatchResult {
  matchedUsername: boolean;
  valid: boolean;
  account?: FixedAccountDefinition;
}

/**
 * Verifies credentials against the configured single-login hospital portal accounts.
 * User ID matching is case-insensitive; password verification is strictly case-sensitive
 * and constant-time.
 */
export function verifyFixedHospitalAccount(
  rawUsername: string,
  rawPassword: string
): FixedAccountMatchResult {
  const cleanUser = rawUsername.trim().toLowerCase();
  if (!cleanUser) {
    return { matchedUsername: false, valid: false };
  }

  const matched = FIXED_ACCOUNTS.find((acc) => acc.username.toLowerCase() === cleanUser);
  if (!matched) {
    return { matchedUsername: false, valid: false };
  }

  const passwordValid = Boolean(rawPassword) && safeCompare(rawPassword, matched.password);
  if (!passwordValid) {
    return { matchedUsername: true, valid: false };
  }

  return {
    matchedUsername: true,
    valid: true,
    account: {
      id: matched.id,
      username: matched.username,
      fullName: matched.fullName,
      role: matched.role,
      doctorId: matched.doctorId,
      specialization: matched.specialization,
      consultationRoom: matched.consultationRoom,
    },
  };
}
