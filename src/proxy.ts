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

function redirectCleanToLogin(request: NextRequest, errorParam?: string): NextResponse {
  const loginUrl = new URL(errorParam ? `/login?error=${errorParam}` : '/login', request.url);
  const res = NextResponse.redirect(loginUrl);
  res.cookies.delete('hms_session_user');
  res.cookies.delete('hms_role');
  res.cookies.delete('hms_verified_role');
  res.cookies.delete('hms_verified_uid');
  return res;
}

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

    const supabase = createServerClient(supabaseUrl, supabaseKey, {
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
    });

    const {
      data: { session },
    } = await supabase.auth.getSession();

    if (session) {
      const cachedRole = request.cookies.get('hms_verified_role')?.value as UserRole | undefined;
      const cachedUid = request.cookies.get('hms_verified_uid')?.value;

      let role: UserRole | undefined;

      if (cachedUid === session.user.id && cachedRole === 'doctor') {
        role = cachedRole;
      } else {
        const { data: profile } = await supabase
          .from('user_profiles')
          .select('role, is_active')
          .eq('id', session.user.id)
          .single();

        if (!profile || !profile.is_active) {
          return redirectCleanToLogin(request, 'account_inactive');
        }

        if (profile.role !== 'doctor') {
          if (pathname.startsWith('/api/')) {
            return NextResponse.json({ error: 'Doctor access only.' }, { status: 403 });
          }
          return redirectCleanToLogin(request);
        }

        role = profile.role as UserRole;

        const isSecure =
          request.nextUrl.protocol === 'https:' ||
          request.headers.get('x-forwarded-proto') === 'https';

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

      if (pathname !== '/' && !canAccess(role, pathname) && !pathname.startsWith('/api/')) {
        return NextResponse.redirect(new URL(ROLE_HOME[role] || '/doctor', request.url));
      }

      return response;
    }
  }

  // 3. Fallback / Cookie session check (server-verified httpOnly cookie prioritized)
  let rawRole: string | undefined =
    request.cookies.get('hms_verified_role')?.value || request.cookies.get('hms_role')?.value;

  if (!rawRole) {
    const sessionCookie = request.cookies.get('hms_session_user')?.value;
    if (sessionCookie) {
      try {
        const parsed = JSON.parse(decodeURIComponent(sessionCookie));
        if (parsed?.role) {
          rawRole = String(parsed.role);
        }
      } catch {
        // invalid cookie
      }
    }
  }

  if (!rawRole || rawRole !== 'doctor') {
    if (pathname.startsWith('/api/')) {
      return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
    }
    return rawRole ? redirectCleanToLogin(request) : NextResponse.redirect(new URL('/login', request.url));
  }

  const roleCookie = rawRole as UserRole;

  if (pathname !== '/' && !pathname.startsWith('/api/') && !canAccess(roleCookie, pathname)) {
    return NextResponse.redirect(new URL(ROLE_HOME[roleCookie] || '/doctor', request.url));
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    '/((?!_next/static|_next/image|favicon.ico|manifest\\.webmanifest|manifest\\.json|sw\\.js|[^/]+\\.(?:png|jpg|jpeg|gif|webp|svg|ico)$).*)',
  ],
};
