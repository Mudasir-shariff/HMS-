import type { UserRole } from '@/lib/types/database';

/** Canonical deterministic UUID for the single-login hospital Doctor portal account */
export const SINGLE_LOGIN_IDS = {
  DOCTOR: '20000000-0000-4000-a000-000000000002',
} as const;

export function isSingleLoginAccountId(id?: string | null): boolean {
  return id === SINGLE_LOGIN_IDS.DOCTOR;
}

/** Pages the Doctor role is allowed to access (prefix match) */
export const ROLE_ALLOWED_PATHS: Record<UserRole, string[]> = {
  doctor: ['/doctor'],
};

/** Default landing page after login */
export const ROLE_HOME: Record<UserRole, string> = {
  doctor: '/doctor',
};

/** Nav items shown in the app shell */
export const ROLE_NAV: Record<UserRole, { name: string; href: string; icon: string }[]> = {
  doctor: [
    { name: 'My Patient Queue', href: '/doctor', icon: 'Stethoscope' },
    { name: 'Prescription Pad', href: '/doctor/prescribe', icon: 'FileText' },
  ],
};

export function canAccess(role: UserRole, pathname: string): boolean {
  return ROLE_ALLOWED_PATHS[role]?.some((allowed) => pathname.startsWith(allowed)) ?? false;
}
