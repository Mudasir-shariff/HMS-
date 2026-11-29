'use client';

import { createContext, useContext, useEffect, useState, useCallback, ReactNode } from 'react';
import { createClient } from '@/lib/supabase/client';
import { isSingleLoginAccountId } from '@/lib/auth/roles';
import type { UserRole, UserAccount } from '@/lib/types/database';

export interface AuthUser {
  id: string;
  email: string;
  fullName: string;
  role: UserRole;
  phone?: string;
  doctorId?: string;
  specialization?: string;
  consultationRoom?: string;
}

interface AuthContextValue {
  user: AuthUser | null;
  loading: boolean;
  signIn: (email: string, password?: string) => Promise<{ success: boolean; role?: UserRole; error?: string }>;
  signOut: () => Promise<void>;
  switchUser: (account: UserAccount) => void;
}

const AuthContext = createContext<AuthContextValue>({
  user: null,
  loading: true,
  signIn: async () => ({ success: false }),
  signOut: async () => {},
  switchUser: () => {},
});

function isValidUUID(id?: string | null): boolean {
  if (!id) return false;
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);
}

function isSupabaseConfigured(): boolean {
  return !!(
    process.env.NEXT_PUBLIC_SUPABASE_URL &&
    (process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) &&
    process.env.NEXT_PUBLIC_SUPABASE_URL !== 'your-supabase-url'
  );
}

// ── Cookie Session Persistence (Survives browser reloads and navigation) ──

function setSessionCookie(u: {
  id: string;
  email: string;
  role: string;
  fullName: string;
  doctorId?: string;
  specialization?: string;
  consultationRoom?: string;
}) {
  if (typeof document === 'undefined') return;
  const val = encodeURIComponent(JSON.stringify(u));
  document.cookie = `hms_session_user=${val}; path=/; max-age=2592000; SameSite=Lax`;
  document.cookie = `hms_role=${u.role}; path=/; max-age=2592000; SameSite=Lax`;
}

function getSessionCookie(): {
  id: string;
  email: string;
  role: string;
  fullName: string;
  doctorId?: string;
  specialization?: string;
  consultationRoom?: string;
} | null {
  if (typeof document === 'undefined') return null;
  const match = document.cookie.match(/(?:^|; )hms_session_user=([^;]*)/);
  if (!match) return null;
  try {
    return JSON.parse(decodeURIComponent(match[1]));
  } catch {
    return null;
  }
}

function clearSessionCookie() {
  if (typeof document === 'undefined') return;
  document.cookie = 'hms_session_user=; path=/; max-age=0; SameSite=Lax';
  document.cookie = 'hms_role=; path=/; max-age=0; SameSite=Lax';
  document.cookie = 'hms_verified_role=; path=/; max-age=0; SameSite=Lax';
  document.cookie = 'hms_verified_uid=; path=/; max-age=0; SameSite=Lax';
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState<boolean>(true);

  const loadUser = useCallback(async (uid?: string, email?: string) => {
    const fallbackCookie = getSessionCookie();
    const isBuiltIn = isSingleLoginAccountId(uid);

    try {
      const supabase = createClient();
      let query = supabase.from('user_profiles').select('*');
      if (uid) {
        query = query.eq('id', uid);
      } else if (email) {
        query = query.ilike('email', email);
      }
      const { data: profile, error: profileError } = await query.maybeSingle();

      // If DB explicitly confirms user is deactivated, revoke session immediately
      if (profile && !profile.is_active) {
        clearSessionCookie();
        setUser(null);
        setLoading(false);
        return null;
      }

      // If no DB row yet for a verified single-login account (or transient network issue), retain cookie session
      if (!profile) {
        if (isBuiltIn && fallbackCookie && fallbackCookie.id === uid) {
          const retainedUser: AuthUser = {
            id: fallbackCookie.id,
            email: fallbackCookie.email,
            fullName: fallbackCookie.fullName,
            role: fallbackCookie.role as UserRole,
            doctorId: fallbackCookie.doctorId,
            specialization: fallbackCookie.specialization,
            consultationRoom: fallbackCookie.consultationRoom,
          };
          setUser(retainedUser);
          setLoading(false);
          return null;
        }
        if (!profileError) {
          clearSessionCookie();
          setUser(null);
        }
        setLoading(false);
        return null;
      }

      let doctorId: string | undefined;
      let specialization: string | undefined = profile.specialization || undefined;
      let consultationRoom: string | undefined = profile.consultation_room || undefined;

      if (profile.role === 'doctor' && isValidUUID(profile.id)) {
        const { data: doc } = await supabase
          .from('doctors')
          .select('id, specialization, consultation_room')
          .or(`user_id.eq.${profile.id},id.eq.${profile.id}`)
          .maybeSingle();
        if (doc) {
          doctorId = doc.id;
          specialization = specialization || doc.specialization || undefined;
          consultationRoom = consultationRoom || doc.consultation_room || undefined;
        } else {
          doctorId = profile.id;
        }
      }

      const authUser: AuthUser = {
        id: profile.id,
        email: profile.email || email || '',
        fullName: profile.full_name,
        role: profile.role as UserRole,
        phone: profile.phone ?? undefined,
        doctorId,
        specialization,
        consultationRoom,
      };

      setUser(authUser);
      setSessionCookie({
        id: profile.id,
        email: profile.email || email || '',
        role: profile.role,
        fullName: profile.full_name,
        doctorId,
        specialization,
        consultationRoom,
      });
      setLoading(false);
      return profile;
    } catch {
      if (isBuiltIn && fallbackCookie && fallbackCookie.id === uid) {
        setLoading(false);
        return null;
      }
      clearSessionCookie();
      setUser(null);
      return null;
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    // 0. Immediate optimistic session recovery from cookie on client mount (<1ms)
    const initialCookie = getSessionCookie();
    if (initialCookie?.id) {
      setUser({
        id: initialCookie.id,
        email: initialCookie.email,
        fullName: initialCookie.fullName,
        role: initialCookie.role as UserRole,
        doctorId: initialCookie.doctorId,
        specialization: initialCookie.specialization,
        consultationRoom: initialCookie.consultationRoom,
      });
      setLoading(false);
    }

    if (!isSupabaseConfigured()) {
      if (!initialCookie?.id) {
        setUser(null);
        setLoading(false);
      }
      return;
    }

    const supabase = createClient();

    // 1. Check Supabase Auth Session
    (supabase.auth as any)
      .getSession()
      .then(async ({ data: { session } }: any) => {
        if (session?.user) {
          await loadUser(session.user.id, session.user.email ?? '');
        } else {
          // 2. Check Cookie Session
          const cookieUser = getSessionCookie();
          if (cookieUser?.id || cookieUser?.email) {
            await loadUser(cookieUser.id, cookieUser.email);
          } else {
            setUser(null);
            setLoading(false);
          }
        }
      })
      .catch(() => {
        const cookieUser = getSessionCookie();
        if (cookieUser?.id || cookieUser?.email) {
          loadUser(cookieUser.id, cookieUser.email);
        } else {
          setUser(null);
          setLoading(false);
        }
      });

    const { data: { subscription } } = (supabase.auth as any).onAuthStateChange(async (_event: any, session: any) => {
      if (session?.user) {
        await loadUser(session.user.id, session.user.email ?? '');
      } else {
        const cookieUser = getSessionCookie();
        if (!cookieUser) {
          setUser(null);
        }
      }
    });

    return () => {
      subscription?.unsubscribe();
    };
  }, [loadUser]);

  async function signIn(username: string, password?: string): Promise<{ success: boolean; role?: UserRole; error?: string }> {
    const cleanUser = username.trim();
    if (!cleanUser || !password) {
      return { success: false, error: 'Please enter both User ID and password.' };
    }

    try {
      const response = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: cleanUser, password }),
      });

      const data = await response.json();
      if (!response.ok || !data?.success || !data?.user) {
        return {
          success: false,
          error: data?.error || 'Invalid user ID or password. Please verify and try again.',
        };
      }

      const authUser: AuthUser = {
        id: data.user.id,
        email: data.user.email,
        fullName: data.user.fullName,
        role: data.user.role as UserRole,
        phone: data.user.phone,
        doctorId: data.user.doctorId,
        specialization: data.user.specialization,
        consultationRoom: data.user.consultationRoom,
      };

      setUser(authUser);
      setSessionCookie({
        id: authUser.id,
        email: authUser.email,
        role: authUser.role,
        fullName: authUser.fullName,
        doctorId: authUser.doctorId,
        specialization: authUser.specialization,
        consultationRoom: authUser.consultationRoom,
      });
      setLoading(false);

      return { success: true, role: authUser.role };
    } catch (err: any) {
      console.error('Sign in error:', err);
      return { success: false, error: err?.message || 'Login failed. Please check network connection.' };
    }
  }

  async function signOut() {
    clearSessionCookie();
    try {
      await fetch('/api/auth/logout', { method: 'POST' });
    } catch {}
    if (isSupabaseConfigured()) {
      const supabase = createClient();
      await (supabase.auth as any).signOut().catch(() => {});
    }
    setUser(null);
    window.location.href = '/login';
  }

  function switchUser(account: UserAccount) {
    setSessionCookie({
      id: account.id,
      email: account.email,
      role: account.role,
      fullName: account.full_name,
    });
    setUser({
      id: account.id,
      email: account.email,
      fullName: account.full_name,
      role: account.role,
      phone: account.phone,
      doctorId: account.role === 'doctor' ? account.id : undefined,
      specialization: account.specialization,
      consultationRoom: account.consultation_room,
    });
    setLoading(false);
  }

  return (
    <AuthContext.Provider value={{ user, loading, signIn, signOut, switchUser }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
