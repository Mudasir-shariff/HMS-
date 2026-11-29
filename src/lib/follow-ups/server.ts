import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { createServerClient } from '@supabase/ssr';
import type { NextRequest } from 'next/server';
import { z } from 'zod';
import type { FollowUpReminder, FollowUpReminderStatus, UserRole } from '@/lib/types/database';

export const FOLLOW_UP_STATUS_VALUES = [
  'pending',
  'sent',
  'confirmed',
  'rescheduled',
  'cancelled',
] as const;

export const UpdateFollowUpReminderSchema = z.object({
  status: z.enum(FOLLOW_UP_STATUS_VALUES).optional(),
  /** Setting openWhatsapp=true records opened_at while leaving status pending unless confirmed sent later */
  openedWhatsapp: z.boolean().optional(),
  notes: z.string().max(500).nullable().optional(),
  openedAt: z.string().datetime().nullable().optional(),
  sentAt: z.string().datetime().nullable().optional(),
  confirmedAt: z.string().datetime().nullable().optional(),
  updatedAt: z.string().datetime().optional(),
});

export interface AuthenticatedStaff {
  userId: string;
  role: UserRole;
  displayName: string;
}

const VALID_ROLES: UserRole[] = ['admin', 'receptionist', 'doctor'];

function isMissingRelationError(err: { code?: string; message?: string } | null | undefined): boolean {
  if (!err) return false;
  const msg = (err.message || '').toLowerCase();
  return (
    err.code === '42P01' ||
    err.code === 'PGRST205' ||
    msg.includes('does not exist') ||
    msg.includes('could not find the table')
  );
}

export function getServerSupabase(): SupabaseClient | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key =
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!url || !key || url === 'your-supabase-url' || url.includes('placeholder')) {
    return null;
  }

  return createClient(url, key, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
}

function parseSessionDisplayName(request: NextRequest): string | null {
  const raw = request.cookies.get('hms_session_user')?.value;
  if (!raw) return null;
  try {
    const parsed = JSON.parse(decodeURIComponent(raw));
    return parsed?.fullName || parsed?.email || null;
  } catch {
    try {
      const parsed = JSON.parse(raw);
      return parsed?.fullName || parsed?.email || null;
    } catch {
      return null;
    }
  }
}

/**
 * Authenticates the API caller using server-verified httpOnly cookies first,
 * falling back to Supabase Auth SSR session verification against user_profiles.
 */
export async function authenticateStaffRequest(
  request: NextRequest
): Promise<AuthenticatedStaff | null> {
  const verifiedRole = request.cookies.get('hms_verified_role')?.value as UserRole | undefined;
  const verifiedUid = request.cookies.get('hms_verified_uid')?.value;
  const displayName = parseSessionDisplayName(request);

  if (verifiedRole && VALID_ROLES.includes(verifiedRole) && verifiedUid) {
    return {
      userId: verifiedUid,
      role: verifiedRole,
      displayName: displayName || (verifiedRole === 'admin' ? 'Administrator' : 'Reception Desk'),
    };
  }

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey =
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

  if (url && anonKey && url !== 'your-supabase-url') {
    try {
      const ssr = createServerClient(url, anonKey, {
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
        const db = getServerSupabase();
        if (db) {
          const { data: profile } = await db
            .from('user_profiles')
            .select('id, role, full_name, is_active')
            .eq('id', session.user.id)
            .maybeSingle();

          if (profile && profile.is_active && VALID_ROLES.includes(profile.role as UserRole)) {
            return {
              userId: profile.id,
              role: profile.role as UserRole,
              displayName: profile.full_name || displayName || 'Hospital Staff',
            };
          }
        }
      }
    } catch {
      // Ignore SSR auth lookup failure and fall through to unauthorized
    }
  }

  return null;
}

export function canManageFollowUps(role: UserRole): boolean {
  return role === 'receptionist' || role === 'admin';
}

// In-memory store used only when Supabase env vars are absent (e.g. offline unit tests)
const memoryReminderStore = new Map<string, FollowUpReminder>();

export function computeNextReminderState(
  existing: FollowUpReminder | undefined,
  visitId: string,
  input: z.infer<typeof UpdateFollowUpReminderSchema>,
  actorName: string
): FollowUpReminder {
  const nowIso = new Date().toISOString();
  const baseStatus: FollowUpReminderStatus = existing?.status || 'pending';

  let nextStatus: FollowUpReminderStatus = baseStatus;
  let openedAt = input.openedAt !== undefined ? input.openedAt : (existing?.opened_at ?? null);
  let sentAt = input.sentAt !== undefined ? input.sentAt : (existing?.sent_at ?? null);
  let confirmedAt =
    input.confirmedAt !== undefined ? input.confirmedAt : (existing?.confirmed_at ?? null);

  if (input.openedWhatsapp) {
    openedAt = input.openedAt || nowIso;
    // Opening WhatsApp never implies message delivery or consent to mark 'sent'
    if (!input.status && baseStatus !== 'sent' && baseStatus !== 'confirmed') {
      nextStatus = baseStatus;
    }
  }

  if (input.status) {
    nextStatus = input.status;
    if (input.status === 'pending') {
      sentAt = null;
      confirmedAt = null;
    } else if (input.status === 'sent') {
      sentAt = input.sentAt || existing?.sent_at || nowIso;
    } else if (input.status === 'confirmed') {
      confirmedAt = input.confirmedAt || existing?.confirmed_at || nowIso;
    }
  }

  return {
    visit_id: visitId,
    status: nextStatus,
    opened_at: openedAt,
    sent_at: sentAt,
    confirmed_at: confirmedAt,
    notes: input.notes !== undefined ? input.notes : (existing?.notes ?? null),
    updated_by: actorName,
    updated_at: input.updatedAt || nowIso,
  };
}

function normalizeRow(row: any): FollowUpReminder {
  return {
    visit_id: String(row.visit_id),
    status: (FOLLOW_UP_STATUS_VALUES.includes(row.status) ? row.status : 'pending') as FollowUpReminderStatus,
    opened_at: row.opened_at || null,
    sent_at: row.sent_at || null,
    confirmed_at: row.confirmed_at || null,
    notes: row.notes ?? null,
    updated_by: row.updated_by || null,
    updated_at: row.updated_at || new Date().toISOString(),
  };
}

export async function listFollowUpReminders(): Promise<{
  reminders: FollowUpReminder[];
  storage: 'table' | 'audit_logs' | 'memory';
}> {
  const supabase = getServerSupabase();
  if (!supabase) {
    return {
      reminders: Array.from(memoryReminderStore.values()).sort(
        (a, b) => new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime()
      ),
      storage: 'memory',
    };
  }

  const tableRes = await supabase
    .from('follow_up_reminders')
    .select('*')
    .order('updated_at', { ascending: false });

  if (!tableRes.error && Array.isArray(tableRes.data)) {
    return {
      reminders: tableRes.data.map(normalizeRow),
      storage: 'table',
    };
  }

  if (!isMissingRelationError(tableRes.error)) {
    throw new Error(tableRes.error?.message || 'Failed to read follow-up reminders.');
  }

  // Fallback before SQL migration runs: read latest snapshot per visit_id from audit_logs
  const auditRes = await supabase
    .from('audit_logs')
    .select('record_id, new_data, created_at')
    .eq('table_name', 'follow_up_reminders')
    .eq('action', 'FOLLOW_UP_REMINDER_UPSERT')
    .order('created_at', { ascending: false })
    .limit(500);

  if (auditRes.error) {
    throw new Error(auditRes.error.message || 'Failed to read follow-up reminder history.');
  }

  const byVisit = new Map<string, FollowUpReminder>();
  for (const row of auditRes.data || []) {
    const visitId = row.new_data?.visit_id || row.record_id;
    if (!visitId || byVisit.has(visitId)) continue;
    byVisit.set(visitId, normalizeRow({ ...row.new_data, visit_id: visitId }));
  }

  return {
    reminders: Array.from(byVisit.values()),
    storage: 'audit_logs',
  };
}

export async function upsertFollowUpReminder(
  visitId: string,
  input: z.infer<typeof UpdateFollowUpReminderSchema>,
  staff: AuthenticatedStaff
): Promise<{
  reminder: FollowUpReminder;
  storage: 'table' | 'audit_logs' | 'memory';
}> {
  const supabase = getServerSupabase();

  if (!supabase) {
    const next = computeNextReminderState(
      memoryReminderStore.get(visitId),
      visitId,
      input,
      staff.displayName
    );
    memoryReminderStore.set(visitId, next);
    return { reminder: next, storage: 'memory' };
  }

  // Verify target visit exists and is not deleted
  const visitCheck = await supabase
    .from('visits')
    .select('id')
    .eq('id', visitId)
    .is('deleted_at', null)
    .maybeSingle();

  if (visitCheck.error) {
    throw new Error(visitCheck.error.message || 'Unable to verify follow-up visit.');
  }
  if (!visitCheck.data) {
    throw new Error('NOT_FOUND: Follow-up visit does not exist or has been removed.');
  }

  // Try dedicated table first
  const existingTable = await supabase
    .from('follow_up_reminders')
    .select('*')
    .eq('visit_id', visitId)
    .maybeSingle();

  if (!existingTable.error) {
    const existing = existingTable.data ? normalizeRow(existingTable.data) : undefined;
    const next = computeNextReminderState(existing, visitId, input, staff.displayName);

    const upsertRes = await supabase
      .from('follow_up_reminders')
      .upsert(next, { onConflict: 'visit_id' })
      .select()
      .single();

    if (upsertRes.error || !upsertRes.data) {
      throw new Error(upsertRes.error?.message || 'Failed to persist follow-up reminder.');
    }

    return { reminder: normalizeRow(upsertRes.data), storage: 'table' };
  }

  if (!isMissingRelationError(existingTable.error)) {
    throw new Error(existingTable.error.message || 'Failed to read existing reminder.');
  }

  // Pre-migration fallback via audit_logs so multi-desk sync works before manual SQL execution
  const auditExisting = await supabase
    .from('audit_logs')
    .select('new_data')
    .eq('table_name', 'follow_up_reminders')
    .eq('action', 'FOLLOW_UP_REMINDER_UPSERT')
    .eq('record_id', visitId)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();

  const existing = auditExisting.data?.new_data
    ? normalizeRow({ ...auditExisting.data.new_data, visit_id: visitId })
    : undefined;
  const next = computeNextReminderState(existing, visitId, input, staff.displayName);

  const insertAudit = await supabase.from('audit_logs').insert({
    table_name: 'follow_up_reminders',
    record_id: visitId,
    action: 'FOLLOW_UP_REMINDER_UPSERT',
    user_id: staff.userId,
    user_role: staff.role,
    old_data: existing || null,
    new_data: {
      ...next,
      user_name: staff.displayName,
      details: `Follow-up reminder set to ${next.status} by ${staff.displayName}`,
    },
    created_at: new Date().toISOString(),
  });

  if (insertAudit.error) {
    throw new Error(insertAudit.error.message || 'Failed to save follow-up reminder.');
  }

  return { reminder: next, storage: 'audit_logs' };
}
