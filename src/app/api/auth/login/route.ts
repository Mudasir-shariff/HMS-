import { NextResponse, type NextRequest } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { z } from 'zod';
import { checkRateLimit } from '@/lib/security/rate-limit';
import { verifyFixedHospitalAccount } from '@/lib/auth/server-accounts';
import { SINGLE_LOGIN_IDS } from '@/lib/auth/roles';
import { getSupabaseServerKey, getSupabaseUrl } from '@/lib/supabase/config';
import type { UserRole } from '@/lib/types/database';

const LoginSchema = z.object({
  username: z.string().trim().min(1, 'User ID is required'),
  password: z.string().min(1, 'Password is required'),
});

const COOKIE_MAX_AGE = 60 * 60 * 24 * 30; // 30 days

function getServerSupabase() {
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

async function withShortTimeout<T>(promise: PromiseLike<T>, ms = 3500): Promise<T | null> {
  let timer: ReturnType<typeof setTimeout> | null = null;
  try {
    return await Promise.race([
      Promise.resolve(promise),
      new Promise<null>((resolve) => {
        timer = setTimeout(() => resolve(null), ms);
      }),
    ]);
  } catch {
    return null;
  } finally {
    if (timer) clearTimeout(timer);
  }
}

function attachSessionCookies(
  request: NextRequest,
  response: NextResponse,
  user: {
    id: string;
    email: string;
    fullName: string;
    role: UserRole;
    phone?: string;
    doctorId?: string;
    specialization?: string;
    consultationRoom?: string;
  }
) {
  const isSecure =
    request.nextUrl.protocol === 'https:' ||
    request.headers.get('x-forwarded-proto') === 'https';

  response.cookies.set(
    'hms_session_user',
    JSON.stringify({
      id: user.id,
      email: user.email,
      role: user.role,
      fullName: user.fullName,
      doctorId: user.doctorId,
      specialization: user.specialization,
      consultationRoom: user.consultationRoom,
    }),
    {
      path: '/',
      maxAge: COOKIE_MAX_AGE,
      sameSite: 'lax',
      httpOnly: false,
      secure: isSecure,
    }
  );

  response.cookies.set('hms_role', user.role, {
    path: '/',
    maxAge: COOKIE_MAX_AGE,
    sameSite: 'lax',
    httpOnly: false,
    secure: isSecure,
  });

  response.cookies.set('hms_verified_role', user.role, {
    path: '/',
    maxAge: COOKIE_MAX_AGE,
    sameSite: 'lax',
    httpOnly: true,
    secure: isSecure,
  });

  response.cookies.set('hms_verified_uid', user.id, {
    path: '/',
    maxAge: COOKIE_MAX_AGE,
    sameSite: 'lax',
    httpOnly: true,
    secure: isSecure,
  });
}

export async function POST(request: NextRequest) {
  const clientIp =
    request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
    request.headers.get('x-real-ip') ||
    'unknown';

  const rate = checkRateLimit(`auth:login:${clientIp}`, {
    windowMs: 60 * 1000,
    maxRequests: 15,
  });

  if (!rate.allowed) {
    return NextResponse.json(
      {
        success: false,
        error: `Too many login attempts. Please wait ${Math.ceil(rate.resetMs / 1000)} seconds and try again.`,
      },
      { status: 429 }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { success: false, error: 'Invalid request payload.' },
      { status: 400 }
    );
  }

  const parsed = LoginSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        success: false,
        error: parsed.error.issues.map((i) => i.message).join(', '),
      },
      { status: 400 }
    );
  }

  const { username, password } = parsed.data;
  const supabase = getServerSupabase();

  // 1. Check built-in single-login hospital credentials first
  const fixedMatch = verifyFixedHospitalAccount(username, password);
  if (fixedMatch.matchedUsername) {
    if (!fixedMatch.valid || !fixedMatch.account) {
      return NextResponse.json(
        { success: false, error: 'Invalid user ID or password. Please verify and try again.' },
        { status: 401 }
      );
    }

    const acc = fixedMatch.account;
    let authUser = {
      id: acc.id,
      email: acc.username,
      fullName: acc.fullName,
      role: acc.role,
      doctorId: acc.doctorId,
      specialization: acc.specialization,
      consultationRoom: acc.consultationRoom,
    };

    // Best-effort sync / enrichment with Supabase user_profiles & doctors tables
    if (supabase) {
      const profileRes = await withShortTimeout(
        supabase
          .from('user_profiles')
          .select('*')
          .or(`id.eq.${acc.id},email.ilike.${acc.username}`)
          .maybeSingle()
      );

      if (profileRes?.data) {
        const dbProfile = profileRes.data;
        if (dbProfile.is_active === false) {
          return NextResponse.json(
            {
              success: false,
              error: 'This account has been deactivated. Please contact hospital administration.',
            },
            { status: 403 }
          );
        }

        const isLegacyPlaceholderDoc =
          acc.role === 'doctor' &&
          (dbProfile.full_name === 'Doctor RK' ||
            dbProfile.full_name === 'Dr. Pruthveesh .R' ||
            dbProfile.specialization === 'General Medicine');

        const resolvedFullName = isLegacyPlaceholderDoc ? acc.fullName : (dbProfile.full_name || acc.fullName);
        const resolvedSpec = isLegacyPlaceholderDoc ? acc.specialization : (dbProfile.specialization || acc.specialization);

        if (isLegacyPlaceholderDoc) {
          void withShortTimeout(
            supabase
              .from('user_profiles')
              .update({
                full_name: acc.fullName,
                specialization: acc.specialization,
                updated_at: new Date().toISOString(),
              })
              .eq('id', dbProfile.id)
          );
          void withShortTimeout(
            supabase
              .from('doctors')
              .upsert({
                id: dbProfile.id,
                user_id: dbProfile.id,
                full_name: acc.fullName,
                specialization: acc.specialization,
                consultation_room: dbProfile.consultation_room || acc.consultationRoom || 'OPD Room 1',
                consultation_fee: dbProfile.consultation_fee ?? 500,
                is_available: true,
                updated_at: new Date().toISOString(),
              })
          );
        }

        authUser = {
          id: dbProfile.id || acc.id,
          email: dbProfile.email || acc.username,
          fullName: resolvedFullName,
          role: (dbProfile.role as UserRole) || acc.role,
          doctorId: acc.role === 'doctor' ? dbProfile.id || acc.doctorId : undefined,
          specialization: resolvedSpec,
          consultationRoom: dbProfile.consultation_room || acc.consultationRoom,
        };
      } else {
        // Seed canonical single-login record non-blocking so DB foreign keys stay consistent
        void withShortTimeout(
          supabase.from('user_profiles').upsert({
            id: acc.id,
            email: acc.username,
            full_name: acc.fullName,
            role: acc.role,
            specialization: acc.role === 'doctor' ? acc.specialization || 'General Medicine' : null,
            consultation_room: acc.role === 'doctor' ? acc.consultationRoom || 'OPD Room 1' : null,
            consultation_fee: acc.role === 'doctor' ? 500 : 0,
            is_active: true,
            updated_at: new Date().toISOString(),
          })
        );

        if (acc.role === 'doctor') {
          void withShortTimeout(
            supabase.from('doctors').upsert({
              id: SINGLE_LOGIN_IDS.DOCTOR,
              user_id: SINGLE_LOGIN_IDS.DOCTOR,
              full_name: acc.fullName,
              specialization: acc.specialization || 'General Medicine',
              consultation_room: acc.consultationRoom || 'OPD Room 1',
              consultation_fee: 500,
              is_available: true,
              updated_at: new Date().toISOString(),
            })
          );
        }
      }
    }

    const response = NextResponse.json({
      success: true,
      role: authUser.role,
      user: authUser,
    });

    attachSessionCookies(request, response, authUser);
    return response;
  }

  // 2. Fallback: verify existing staff/admin accounts stored in Supabase user_profiles or Auth
  if (supabase) {
    const cleanIdentifier = username.trim().toLowerCase();
    const profileRes = await withShortTimeout(
      supabase
        .from('user_profiles')
        .select('*')
        .ilike('email', cleanIdentifier)
        .maybeSingle()
    );

    const dbProfile = profileRes?.data;
    if (dbProfile) {
      if (dbProfile.role === 'doctor' && dbProfile.id !== SINGLE_LOGIN_IDS.DOCTOR) {
        return NextResponse.json(
          {
            success: false,
            error: 'Legacy doctor login disabled. Only the single hospital doctor login (Doctor@RK) is active.',
          },
          { status: 403 }
        );
      }

      if (!dbProfile.is_active) {
        return NextResponse.json(
          {
            success: false,
            error: 'This account has been deactivated. Please contact hospital administration.',
          },
          { status: 403 }
        );
      }

      let authenticated = false;
      if (dbProfile.password && dbProfile.password === password) {
        authenticated = true;
      } else if (cleanIdentifier.includes('@')) {
        const authRes = await withShortTimeout(
          supabase.auth.signInWithPassword({ email: cleanIdentifier, password })
        );
        if (authRes?.data?.session?.user && !authRes.error) {
          authenticated = true;
        }
      }

      if (authenticated) {
        let doctorId: string | undefined;
        if (dbProfile.role === 'doctor') {
          const docRes = await withShortTimeout(
            supabase
              .from('doctors')
              .select('id, specialization, consultation_room')
              .or(`user_id.eq.${dbProfile.id},id.eq.${dbProfile.id}`)
              .maybeSingle()
          );
          doctorId = docRes?.data?.id || dbProfile.id;
        }

        const authUser = {
          id: dbProfile.id,
          email: dbProfile.email || cleanIdentifier,
          fullName: dbProfile.full_name,
          role: dbProfile.role as UserRole,
          phone: dbProfile.phone || undefined,
          doctorId,
          specialization: dbProfile.specialization || undefined,
          consultationRoom: dbProfile.consultation_room || undefined,
        };

        const response = NextResponse.json({
          success: true,
          role: authUser.role,
          user: authUser,
        });

        attachSessionCookies(request, response, authUser);
        return response;
      }
    }
  }

  return NextResponse.json(
    { success: false, error: 'Invalid user ID or password. Please verify and try again.' },
    { status: 401 }
  );
}
