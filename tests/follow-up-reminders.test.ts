import { describe, it, expect } from 'vitest';
import {
  authenticateStaffRequest,
  computeNextReminderState,
  canManageFollowUps,
  UpdateFollowUpReminderSchema,
} from '../src/lib/follow-ups/server';

function makeMockRequest(cookieMap: Record<string, string>) {
  return {
    cookies: {
      get(name: string) {
        return cookieMap[name] !== undefined ? { name, value: cookieMap[name] } : undefined;
      },
      getAll() {
        return Object.entries(cookieMap).map(([name, value]) => ({ name, value }));
      },
    },
  } as any;
}

function makeMockDb(profile: Record<string, any> | null, error: any = null) {
  return {
    from: () => ({
      select: () => ({
        eq: () => ({
          maybeSingle: async () => ({ data: profile, error }),
        }),
      }),
    }),
  } as any;
}

describe('Cross-Desk Follow-Up Reminder Logic & Permissions', () => {
  const visitId = '11111111-1111-4111-a111-111111111111';

  it('allows receptionist and admin roles and blocks doctor role from reminder updates', () => {
    expect(canManageFollowUps('receptionist')).toBe(true);
    expect(canManageFollowUps('admin')).toBe(true);
    expect(canManageFollowUps('doctor')).toBe(false);
  });

  it('leaves reminder pending when staff only open WhatsApp', () => {
    const next = computeNextReminderState(
      undefined,
      visitId,
      { openedWhatsapp: true },
      'RK Hospital Reception'
    );

    expect(next.visit_id).toBe(visitId);
    expect(next.status).toBe('pending');
    expect(next.opened_at).toBeTruthy();
    expect(next.sent_at).toBeNull();
    expect(next.updated_by).toBe('RK Hospital Reception');
  });

  it('records sent_at only after explicit Sent status confirmation', () => {
    const afterOpen = computeNextReminderState(
      undefined,
      visitId,
      { openedWhatsapp: true },
      'Desk 1'
    );

    const afterSendConfirm = computeNextReminderState(
      afterOpen,
      visitId,
      { status: 'sent' },
      'Desk 2'
    );

    expect(afterSendConfirm.status).toBe('sent');
    expect(afterSendConfirm.opened_at).toBe(afterOpen.opened_at);
    expect(afterSendConfirm.sent_at).toBeTruthy();
    expect(afterSendConfirm.updated_by).toBe('Desk 2');
  });

  it('preserves confirmed timestamp and resets timestamps when returned to pending', () => {
    const sentState = computeNextReminderState(
      undefined,
      visitId,
      { status: 'sent' },
      'Desk 1'
    );

    const confirmedState = computeNextReminderState(
      sentState,
      visitId,
      { status: 'confirmed' },
      'Desk 2'
    );
    expect(confirmedState.status).toBe('confirmed');
    expect(confirmedState.sent_at).toBe(sentState.sent_at);
    expect(confirmedState.confirmed_at).toBeTruthy();

    const resetPending = computeNextReminderState(
      confirmedState,
      visitId,
      { status: 'pending' },
      'Desk 1'
    );
    expect(resetPending.status).toBe('pending');
    expect(resetPending.sent_at).toBeNull();
    expect(resetPending.confirmed_at).toBeNull();
  });

  it('validates allowed status enum values cleanly', () => {
    expect(UpdateFollowUpReminderSchema.safeParse({ status: 'sent' }).success).toBe(true);
    expect(UpdateFollowUpReminderSchema.safeParse({ openedWhatsapp: true }).success).toBe(true);
    expect(UpdateFollowUpReminderSchema.safeParse({ status: 'bogus_status' }).success).toBe(false);
  });

  it('authenticates staff from httpOnly verified cookies directly', async () => {
    const req = makeMockRequest({
      hms_verified_role: 'receptionist',
      hms_verified_uid: '10000000-0000-4000-a000-000000000001',
      hms_session_user: encodeURIComponent(JSON.stringify({ fullName: 'RK Hospital Reception' })),
    });
    const staff = await authenticateStaffRequest(req, null);
    expect(staff).toEqual({
      userId: '10000000-0000-4000-a000-000000000001',
      role: 'receptionist',
      displayName: 'RK Hospital Reception',
    });
  });

  it('falls back to DB-verified active profile when hms_verified_* cookies are absent', async () => {
    const uid = '10000000-0000-4000-a000-000000000001';
    const req = makeMockRequest({
      hms_session_user: encodeURIComponent(
        JSON.stringify({ id: uid, role: 'receptionist', fullName: 'RK Hospital Reception' })
      ),
    });
    const db = makeMockDb({
      id: uid,
      role: 'receptionist',
      full_name: 'RK Hospital Reception',
      is_active: true,
      deleted_at: null,
    });
    const staff = await authenticateStaffRequest(req, db);
    expect(staff).toEqual({
      userId: uid,
      role: 'receptionist',
      displayName: 'RK Hospital Reception',
    });
  });

  it('rejects inactive or unknown staff profiles on fallback cookie auth', async () => {
    const uid = '10000000-0000-4000-a000-000000000001';
    const req = makeMockRequest({
      hms_session_user: JSON.stringify({ id: uid, role: 'receptionist' }),
    });
    const inactiveDb = makeMockDb({
      id: uid,
      role: 'receptionist',
      full_name: 'Deactivated',
      is_active: false,
      deleted_at: null,
    });
    expect(await authenticateStaffRequest(req, inactiveDb)).toBeNull();
    expect(await authenticateStaffRequest(req, makeMockDb(null))).toBeNull();
  });
});
