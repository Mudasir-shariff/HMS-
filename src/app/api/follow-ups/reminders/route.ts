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
    return NextResponse.json({ reminders, storage });
  } catch (err: any) {
    return NextResponse.json(
      { error: err?.message || 'Failed to load follow-up reminders.' },
      { status: 500 }
    );
  }
}
