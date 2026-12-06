import { NextResponse, type NextRequest } from 'next/server';
import {
  authenticateStaffRequest,
  canManageFollowUps,
  listFollowUpReminders,
} from '@/lib/follow-ups/server';

export async function GET(request: NextRequest) {
  const staff = await authenticateStaffRequest(request);
  if (!staff) {
    return NextResponse.json(
      { error: 'Authentication required to view follow-up reminders.' },
      { status: 401 }
    );
  }

  if (!canManageFollowUps(staff.role)) {
    return NextResponse.json(
      { error: 'Only Reception or Admin staff can access follow-up reminders.' },
      { status: 403 }
    );
  }

  try {
    const { reminders, storage } = await listFollowUpReminders();
    const response = NextResponse.json({ reminders, storage });

    // Backfill httpOnly verified cookies if authenticated via DB-verified fallback
    if (!request.cookies.get('hms_verified_uid')?.value || !request.cookies.get('hms_verified_role')?.value) {
      const isSecure =
        request.nextUrl.protocol === 'https:' ||
        request.headers.get('x-forwarded-proto') === 'https';
      const maxAge = 60 * 60 * 24 * 30;
      response.cookies.set('hms_verified_role', staff.role, {
        path: '/',
        maxAge,
        sameSite: 'lax',
        httpOnly: true,
        secure: isSecure,
      });
      response.cookies.set('hms_verified_uid', staff.userId, {
        path: '/',
        maxAge,
        sameSite: 'lax',
        httpOnly: true,
        secure: isSecure,
      });
    }

    return response;
  } catch (err: any) {
    return NextResponse.json(
      { error: err?.message || 'Failed to load follow-up reminders.' },
      { status: 500 }
    );
  }
}
