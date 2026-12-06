import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { createServerClient } from '@supabase/ssr';
import type { NextRequest } from 'next/server';
import { getSupabasePublicKey, getSupabaseServerKey, getSupabaseUrl } from '../supabase/config';
import type { UserRole } from '@/lib/types/database';

export interface AuthenticatedStaff {
  userId: string;
  role: UserRole;
  displayName: string;
}

const VALID_ROLES: UserRole[] = ['admin', 'receptionist', 'doctor'];
const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface ParsedSessionCookie {
  id?: string;
  role?: string;
  fullName?: string;
  email?: string;
}

export function getServerSupabase(): SupabaseClient | null {
  const url = getSupabaseUrl();
  const key = getSupabaseServerKey();

  if (!url || !key) {
    return null;
  }

  return createClient(url, key, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
}

export function parseSessionCookie(request: NextRequest): ParsedSessionCookie | null {
  const raw = request.cookies.get('hms_session_user')?.value;
  if (!raw) return null;
  for (const candidate of [
    () => JSON.parse(decodeURIComponent(raw)),
    () => JSON.parse(raw),
  ]) {
    try {
      const parsed = candidate();
      if (parsed && typeof parsed === 'object') {
        return parsed as ParsedSessionCookie;
      }
    } catch {
      // Try next parser
    }
  }
  return null;
}

async function verifyActiveStaffProfile(
  db: SupabaseClient,
  userId: string,
  fallbackDisplayName?: string | null
): Promise<AuthenticatedStaff | null> {
  if (!UUID_REGEX.test(userId)) return null;

  const { data: profile, error } = await db
    .from('user_profiles')
    .select('id, role, full_name, is_active, deleted_at')
    .eq('id', userId)
    .maybeSingle();

  if (
    error ||
    !profile ||
    profile.deleted_at ||
    !profile.is_active ||
    !VALID_ROLES.includes(profile.role as UserRole)
  ) {
    return null;
  }

  return {
    userId: profile.id,
    role: profile.role as UserRole,
    displayName: profile.full_name || fallbackDisplayName || 'Hospital Staff',
  };
}

/**
 * Authenticates API requests using server-verified httpOnly cookies first,
 * falling back to Supabase Auth SSR session verification or DB-verified staff profile lookup.
 */
export async function authenticateStaffRequest(
  request: NextRequest,
  dbOverride?: SupabaseClient | null
): Promise<AuthenticatedStaff | null> {
  const verifiedRole = request.cookies.get('hms_verified_role')?.value as UserRole | undefined;
  const verifiedUid = request.cookies.get('hms_verified_uid')?.value;
  const sessionCookie = parseSessionCookie(request);
  const displayName = sessionCookie?.fullName || sessionCookie?.email || null;

  if (verifiedRole && VALID_ROLES.includes(verifiedRole) && verifiedUid) {
    return {
      userId: verifiedUid,
      role: verifiedRole,
      displayName: displayName || (verifiedRole === 'admin' ? 'Administrator' : 'Hospital Staff'),
    };
  }

  const db = dbOverride !== undefined ? dbOverride : getServerSupabase();
  const url = getSupabaseUrl();
  const publicKey = getSupabasePublicKey();

  if (url && publicKey && db) {
    try {
      const ssr = createServerClient(url, publicKey, {
        cookies: {
          getAll() {
            return request.cookies.getAll();
          },
          setAll() {},
        },
      });
      const {
        data: { session },
      } = await ssr.auth.getSession();

      if (session?.user?.id) {
        const verified = await verifyActiveStaffProfile(db, session.user.id, displayName);
        if (verified) return verified;
      }
    } catch {
      // Ignore SSR auth lookup failure and fall through to DB-verified session cookie check
    }
  }

  if (db && sessionCookie?.id) {
    const verified = await verifyActiveStaffProfile(db, sessionCookie.id, displayName);
    if (verified) return verified;
  }

  return null;
}

export function isDoctorRole(role: UserRole): boolean {
  return role === 'doctor';
}
