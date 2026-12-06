import { createServerClient } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';
import { canAccess, ROLE_HOME } from '@/lib/auth/roles';
import { getSupabasePublicKey, getSupabaseUrl } from '@/lib/supabase/config';
import type { UserRole } from '@/lib/types/database';

const PUBLIC_PATHS = [
  '/login',
  '/privacy-policy',
  '/terms-and-conditions',
  '/manifest.webmanifest',
  '/manifest.json',
  '/favicon.ico',
  '/icon.png',
  '/apple-icon.png',
  '/sw.js',
  '/api/health',
  '/api/auth',
];

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  const isPublicPath = PUBLIC_PATHS.some((p) => pathname === p || pathname.startsWith(p + '/'));

  // 1. Allow public authentication and information endpoints always
  if (isPublicPath) {
    return NextResponse.next();
  }

  // 2. If Supabase credentials are provided, use Supabase SSR session
  const supabaseUrl = getSupabaseUrl();
  const supabaseKey = getSupabasePublicKey();
  if (supabaseUrl && supabaseKey) {
    const response = NextResponse.next({
      request: { headers: request.headers },
    });

    const supabase = createServerClient(
      supabaseUrl,
      supabaseKey,
      {
        cookies: {
          getAll() {
            return request.cookies.getAll();
          },
          setAll(cookiesToSet) {
            cookiesToSet.forEach(({ name, value, options }) => {
              request.cookies.set(name, value);
              response.cookies.set(name, value, options);
            });
          },
        },
      }
    );

    const {
      data: { session },
    } = await supabase.auth.getSession();

    if (session) {
      // Check cached verified role cookie first (0ms DB roundtrip)
      const cachedRole = request.cookies.get('hms_verified_role')?.value as UserRole | undefined;
      const cachedUid = request.cookies.get('hms_verified_uid')?.value;

      let role: UserRole | undefined;

      if (cachedUid === session.user.id && cachedRole) {
        role = cachedRole;
      } else {
        const { data: profile } = await supabase
          .from('user_profiles')
          .select('role, is_active')
          .eq('id', session.user.id)
          .single();

        if (!profile || !profile.is_active) {
          return NextResponse.redirect(new URL('/login?error=account_inactive', request.url));
        }

        role = profile.role as UserRole;

        const isSecure =
          request.nextUrl.protocol === 'https:' ||
          request.headers.get('x-forwarded-proto') === 'https';

        // Cache verified role across desk session (30 days)
        response.cookies.set('hms_verified_role', role, {
          maxAge: 60 * 60 * 24 * 30,
          path: '/',
          httpOnly: true,
          sameSite: 'lax',
          secure: isSecure,
        });
        response.cookies.set('hms_verified_uid', session.user.id, {
          maxAge: 60 * 60 * 24 * 30,
          path: '/',
          httpOnly: true,
          sameSite: 'lax',
          secure: isSecure,
        });
      }

      if (pathname.startsWith('/api/follow-ups')) {
        if (role !== 'receptionist' && role !== 'admin') {
          return NextResponse.json(
            { error: 'Only Reception or Admin staff can manage follow-up reminders.' },
            { status: 403 }
          );
        }
        return response;
      }

      if (pathname.startsWith('/api/prescriptions')) {
        if (request.method !== 'GET' && role !== 'doctor') {
          return NextResponse.json(
            { error: 'Only authorised doctors can create, modify, or finalise prescriptions.' },
            { status: 403 }
          );
        }
        return response;
      }

      if (pathname.startsWith('/api/patients')) {
        return response;
      }

      if (pathname !== '/' && !canAccess(role, pathname)) {
        if (pathname.startsWith('/api/')) {
          return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
        }
        return NextResponse.redirect(new URL(ROLE_HOME[role], request.url));
      }

      return response;
    }
  }

  // 3. Fallback / Cookie session check (server-verified httpOnly cookie prioritized):
  let roleCookie = (
    request.cookies.get('hms_verified_role')?.value ||
    request.cookies.get('hms_role')?.value
  ) as UserRole | undefined;

  if (!roleCookie) {
    const sessionCookie = request.cookies.get('hms_session_user')?.value;
    if (sessionCookie) {
      try {
        const parsed = JSON.parse(decodeURIComponent(sessionCookie));
        if (parsed?.role) {
          roleCookie = parsed.role as UserRole;
        }
      } catch {
        // invalid cookie
      }
    }
  }

  // If no session and no role cookie on protected path, redirect to single login (or return 401 for API routes)
  if (!roleCookie && !isPublicPath) {
    if (pathname.startsWith('/api/')) {
      return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
    }
    return NextResponse.redirect(new URL('/login', request.url));
  }

  // API authorization check
  if (pathname.startsWith('/api/follow-ups')) {
    if (roleCookie !== 'receptionist' && roleCookie !== 'admin') {
      return NextResponse.json(
        { error: 'Only Reception or Admin staff can manage follow-up reminders.' },
        { status: 403 }
      );
    }
    return NextResponse.next();
  }

  if (pathname.startsWith('/api/prescriptions')) {
    if (request.method !== 'GET' && roleCookie !== 'doctor') {
      return NextResponse.json(
        { error: 'Only authorised doctors can create, modify, or finalise prescriptions.' },
        { status: 403 }
      );
    }
    return NextResponse.next();
  }

  if (pathname.startsWith('/api/patients')) {
    return NextResponse.next();
  }

  // Lock down /register for non-admin sessions in single-login mode
  if (pathname.startsWith('/register') && roleCookie !== 'admin') {
    return NextResponse.redirect(new URL(roleCookie ? ROLE_HOME[roleCookie] : '/login', request.url));
  }

  // If role cookie exists, enforce role-based access control
  if (roleCookie && pathname !== '/' && !canAccess(roleCookie, pathname)) {
    if (pathname.startsWith('/api/')) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }
    return NextResponse.redirect(new URL(ROLE_HOME[roleCookie], request.url));
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    '/((?!_next/static|_next/image|favicon.ico|manifest\\.webmanifest|manifest\\.json|sw\\.js|[^/]+\\.(?:png|jpg|jpeg|gif|webp|svg|ico)$).*)',
  ],
};
