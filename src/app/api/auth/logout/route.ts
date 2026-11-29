import { NextResponse } from 'next/server';

const COOKIE_NAMES = [
  'hms_session_user',
  'hms_role',
  'hms_verified_role',
  'hms_verified_uid',
] as const;

export async function POST() {
  const response = NextResponse.json({ success: true });

  for (const name of COOKIE_NAMES) {
    response.cookies.set(name, '', {
      path: '/',
      maxAge: 0,
      sameSite: 'lax',
    });
  }

  return response;
}
