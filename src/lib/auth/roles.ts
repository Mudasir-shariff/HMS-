import type { UserRole } from '@/lib/types/database';

/** Canonical deterministic UUIDs for single-login hospital portal accounts */
export const SINGLE_LOGIN_IDS = {
  RECEPTIONIST: '10000000-0000-4000-a000-000000000001',
  DOCTOR: '20000000-0000-4000-a000-000000000002',
} as const;

export function isSingleLoginAccountId(id?: string | null): boolean {
  return id === SINGLE_LOGIN_IDS.RECEPTIONIST || id === SINGLE_LOGIN_IDS.DOCTOR;
}

/** Pages each role is allowed to access (prefix match) */
export const ROLE_ALLOWED_PATHS: Record<UserRole, string[]> = {
  admin:       ['/admin', '/reception', '/doctor', '/ip', '/analytics', '/settings'],
  receptionist:['/reception', '/ip'],
  doctor:      ['/doctor'],
};

/** Default landing page after login per role */
export const ROLE_HOME: Record<UserRole, string> = {
  admin:       '/admin',
  receptionist:'/reception',
  doctor:      '/doctor',
};

/** Nav items shown per role in the app shell */
export const ROLE_NAV: Record<UserRole, { name: string; href: string; icon: string }[]> = {
  admin: [
    { name: 'Admin panel', href: '/admin',     icon: 'Shield' },
    { name: 'Reception',   href: '/reception', icon: 'ClipboardList' },
    { name: 'Doctor',      href: '/doctor',    icon: 'Stethoscope' },
    { name: 'In-patient',  href: '/ip',        icon: 'BedDouble' },
    { name: 'Analytics',   href: '/analytics', icon: 'BarChart3' },
    { name: 'Settings',    href: '/settings',  icon: 'Settings' },
  ],
  receptionist: [
    { name: 'Reception', href: '/reception', icon: 'ClipboardList' },
    { name: 'In-Patient (IP)', href: '/ip', icon: 'BedDouble' },
  ],
  doctor: [
    { name: 'My queue',     href: '/doctor',           icon: 'Stethoscope' },
    { name: 'Prescribe',    href: '/doctor/prescribe', icon: 'FileText' },
  ],
};

export function canAccess(role: UserRole, pathname: string): boolean {
  if (role === 'admin') return true;
  return ROLE_ALLOWED_PATHS[role]?.some((allowed) => pathname.startsWith(allowed)) ?? false;
}
