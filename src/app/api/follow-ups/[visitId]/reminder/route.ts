import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import {
  authenticateStaffRequest,
  canManageFollowUps,
  UpdateFollowUpReminderSchema,
  upsertFollowUpReminder,
} from '@/lib/follow-ups/server';

const VisitIdSchema = z.string().uuid('Invalid visit ID');

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ visitId: string }> }
) {
  const staff = await authenticateStaffRequest(request);
  if (!staff) {
    return NextResponse.json(
      { error: 'Authentication required to update follow-up reminders.' },
      { status: 401 }
    );
  }

  if (!canManageFollowUps(staff.role)) {
    return NextResponse.json(
      { error: 'Only Reception or Admin staff can update follow-up reminders.' },
      { status: 403 }
    );
  }

  const { visitId } = await context.params;
  const idCheck = VisitIdSchema.safeParse(visitId);
  if (!idCheck.success) {
    return NextResponse.json(
      { error: 'A valid follow-up visit UUID is required.' },
      { status: 400 }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON request payload.' }, { status: 400 });
  }

  const parsed = UpdateFollowUpReminderSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues.map((i) => i.message).join(', ') || 'Invalid reminder payload.' },
      { status: 400 }
    );
  }

  if (
    parsed.data.status === undefined &&
    parsed.data.openedWhatsapp === undefined &&
    parsed.data.notes === undefined
  ) {
    return NextResponse.json(
      { error: 'No follow-up reminder changes supplied.' },
      { status: 400 }
    );
  }

  try {
    const { reminder, storage } = await upsertFollowUpReminder(visitId, parsed.data, staff);
    return NextResponse.json({ reminder, storage });
  } catch (err: any) {
    const msg = err?.message || 'Unable to save follow-up reminder.';
    if (msg.startsWith('NOT_FOUND:')) {
      return NextResponse.json({ error: msg.replace('NOT_FOUND:', '').trim() }, { status: 404 });
    }
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
