'use client';

import React, { createContext, useContext, useEffect, useState, useCallback, useRef } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { createClient } from '@/lib/supabase/client';
import { queryKeys } from '@/lib/query/keys';
import type { Visit, Patient, Prescription, PrescriptionItem, FollowUpReminder } from '@/lib/types/database';
import {
  type ConnectionStatus,
  REALTIME_SUBSCRIBE_TIMEOUT_MS,
  computeSubscriptionTransition,
  isSupabaseClientConfigured,
} from './connection-state';

export type { ConnectionStatus };

const SHARED_HOSPITAL_CHANNEL = 'hospital-live-sync';

let activeRealtimeChannel: any = null;

/**
 * Ultra-fast (<30ms) WebSocket peer broadcast across all hospital terminals.
 * Sends data payloads directly to doctors, pharmacists, and receptionists
 * without waiting for database polling or HTTP REST round-trips.
 */
export function broadcastChange(event: string, payload: any) {
  if (activeRealtimeChannel) {
    try {
      activeRealtimeChannel.send({
        type: 'broadcast',
        event,
        payload,
      });
    } catch (err) {
      console.warn('Realtime broadcast error:', err);
    }
  }
}

interface RealtimeContextValue {
  status: ConnectionStatus;
  lastSyncedAt: Date | null;
  reconnect: () => void;
  broadcast: (event: string, payload: any) => void;
}

const RealtimeContext = createContext<RealtimeContextValue>({
  status: 'reconnecting',
  lastSyncedAt: null,
  reconnect: () => {},
  broadcast: () => {},
});

export function useRealtime() {
  return useContext(RealtimeContext);
}

export function RealtimeProvider({ children }: { children: React.ReactNode }) {
  const queryClient = useQueryClient();
  const [status, setStatus] = useState<ConnectionStatus>('reconnecting');
  const [lastSyncedAt, setLastSyncedAt] = useState<Date | null>(null);
  const [connectionEpoch, setConnectionEpoch] = useState(0);

  const statusRef = useRef<ConnectionStatus>('reconnecting');
  const retryCountRef = useRef(0);
  const retryTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const updateStatus = useCallback((next: ConnectionStatus) => {
    statusRef.current = next;
    setStatus(next);
  }, []);

  const clearRetryTimer = useCallback(() => {
    if (retryTimerRef.current) {
      clearTimeout(retryTimerRef.current);
      retryTimerRef.current = null;
    }
  }, []);

  const refetchAllActive = useCallback(() => {
    queryClient.refetchQueries({ type: 'active' });
    setLastSyncedAt(new Date());
  }, [queryClient]);

  const triggerReconnect = useCallback(
    (options?: { refetch?: boolean; resetRetries?: boolean }) => {
      clearRetryTimer();
      if (options?.resetRetries) {
        retryCountRef.current = 0;
      }

      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        activeRealtimeChannel = null;
        updateStatus('offline');
        return;
      }

      updateStatus('reconnecting');
      setConnectionEpoch((prev) => prev + 1);
      if (options?.refetch) {
        refetchAllActive();
      }
    },
    [clearRetryTimer, refetchAllActive, updateStatus]
  );

  // Window Focus, Tab Visibility & Online/Offline recovery listeners
  useEffect(() => {
    function handleOnline() {
      triggerReconnect({ refetch: true, resetRetries: true });
    }

    function handleOffline() {
      clearRetryTimer();
      activeRealtimeChannel = null;
      updateStatus('offline');
    }

    function handleFocus() {
      refetchAllActive();
      if (typeof navigator !== 'undefined' && navigator.onLine && statusRef.current !== 'connected') {
        triggerReconnect({ refetch: false, resetRetries: true });
      }
    }

    function handleVisibilityChange() {
      if (document.visibilityState !== 'visible') return;
      refetchAllActive();
      const channelJoined = activeRealtimeChannel?.state === 'joined';
      if (
        typeof navigator !== 'undefined' &&
        navigator.onLine &&
        (statusRef.current !== 'connected' || !channelJoined)
      ) {
        triggerReconnect({ refetch: false, resetRetries: true });
      }
    }

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    window.addEventListener('focus', handleFocus);
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      clearRetryTimer();
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener('focus', handleFocus);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [clearRetryTimer, refetchAllActive, triggerReconnect, updateStatus]);

  // Main Persistent Realtime Channel (One channel per session across all tables)
  useEffect(() => {
    if (typeof window === 'undefined') return;

    let isDisposed = false;

    if (!navigator.onLine || !isSupabaseClientConfigured()) {
      queueMicrotask(() => {
        if (!isDisposed) {
          activeRealtimeChannel = null;
          updateStatus('offline');
        }
      });
      return () => {
        isDisposed = true;
      };
    }

    const supabase = createClient();

    // Remove any lingering instance of the shared channel before subscribing cleanly
    for (const stale of supabase.getChannels()) {
      if (stale.topic === `realtime:${SHARED_HOSPITAL_CHANNEL}` || stale.topic === SHARED_HOSPITAL_CHANNEL) {
        try {
          void supabase.removeChannel(stale);
        } catch {
          // Ignore stale cleanup failures
        }
      }
    }

    const channel = supabase.channel(SHARED_HOSPITAL_CHANNEL, {
      config: {
        broadcast: { self: true },
      },
    });

    // ═════════════════════════════════════════════════════════════════════
    // A. ULTRA-FAST WEBSOCKET BROADCAST LISTENERS (<30ms peer-to-peer data)
    // ═════════════════════════════════════════════════════════════════════

    // 1. Visit Updated (Token state changes, cabin handoffs, completed visits)
    channel.on('broadcast', { event: 'visit_updated' }, ({ payload }) => {
      setLastSyncedAt(new Date());
      const updated = payload?.visit as Visit;
      if (!updated?.id) return;
      queryClient.setQueriesData<Visit[]>({ queryKey: ['visits'] }, (old) => {
        if (!old) return [updated];
        const exists = old.some((v) => v.id === updated.id);
        if (exists) {
          return old.map((v) => (v.id === updated.id ? { ...v, ...updated } : v));
        }
        return [...old, updated];
      });
    });

    // 1b. Visits Deleted (Reception/Admin Queue Deletion)
    channel.on('broadcast', { event: 'visits_deleted' }, ({ payload }) => {
      setLastSyncedAt(new Date());
      const ids: string[] = payload?.visitIds || (payload?.visitId ? [payload.visitId] : []);
      if (!ids.length) return;
      queryClient.setQueriesData<Visit[]>({ queryKey: ['visits'] }, (old) => {
        if (!old) return [];
        return old.filter((v) => !ids.includes(v.id));
      });
      queryClient.invalidateQueries({ queryKey: queryKeys.visits.all });
    });

    // 2. Patient Registered (Reception -> Instant Doctor Cabin Queue)
    channel.on('broadcast', { event: 'patient_registered' }, ({ payload }) => {
      setLastSyncedAt(new Date());
      const { patient, visit } = payload || {};
      if (patient?.id) {
        queryClient.setQueriesData<Patient[]>({ queryKey: ['patients'] }, (old) => {
          if (!old) return [patient];
          return old.some((p) => p.id === patient.id) ? old.map((p) => (p.id === patient.id ? patient : p)) : [patient, ...old];
        });
      }
      if (visit?.id) {
        queryClient.setQueriesData<Visit[]>({ queryKey: ['visits'] }, (old) => {
          if (!old) return [visit];
          if (old.some((v) => v.id === visit.id)) return old.map((v) => (v.id === visit.id ? visit : v));
          const next = [...old, visit];
          next.sort((a, b) => (Number(a.token_number) || 0) - (Number(b.token_number) || 0));
          return next;
        });
      }
    });

    // 3. Prescription Created (Doctor Finalize -> Instant Consultation Complete & OPD Rx)
    channel.on('broadcast', { event: 'prescription_created' }, ({ payload }) => {
      setLastSyncedAt(new Date());
      const { prescription, visit } = payload || {};
      if (prescription?.id) {
        queryClient.setQueriesData<Prescription[]>({ queryKey: ['prescriptions'] }, (old) => {
          if (!old) return [prescription];
          const idx = old.findIndex((p) => p.id === prescription.id);
          if (idx >= 0) {
            const next = [...old];
            next[idx] = { ...prescription, items: prescription.items || next[idx].items || [] };
            return next;
          }
          return [prescription, ...old];
        });
      }
      if (visit?.id) {
        queryClient.setQueriesData<Visit[]>({ queryKey: ['visits'] }, (old) => {
          if (!old) return [];
          return old.map((v) => (v.id === visit.id ? { ...v, ...visit, status: 'completed' } : v));
        });
      }
    });

    // Debounced query invalidation helpers
    let visitDebounceTimer: any = null;
    const triggerVisitInvalidation = () => {
      if (visitDebounceTimer) clearTimeout(visitDebounceTimer);
      visitDebounceTimer = setTimeout(() => {
        setLastSyncedAt(new Date());
        queryClient.invalidateQueries({ queryKey: queryKeys.visits.all });
      }, 300);
    };

    let patientDebounceTimer: any = null;
    const triggerPatientInvalidation = () => {
      if (patientDebounceTimer) clearTimeout(patientDebounceTimer);
      patientDebounceTimer = setTimeout(() => {
        setLastSyncedAt(new Date());
        queryClient.invalidateQueries({ queryKey: queryKeys.patients.all });
      }, 300);
    };

    // ── 1. VISITS (Live OPD Queue & Status updates across all roles) ──
    channel.on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'visits' },
      (payload) => {
        setLastSyncedAt(new Date());

        queryClient.setQueriesData<Visit[]>(
          { queryKey: ['visits'] },
          (oldVisits) => {
            if (!oldVisits) return oldVisits;

            if (payload.eventType === 'INSERT') {
              const newVisit = payload.new as Visit;
              if (oldVisits.some((v) => v.id === newVisit.id)) return oldVisits;
              const next = [...oldVisits, newVisit];
              next.sort((a, b) => (Number(a.token_number) || 0) - (Number(b.token_number) || 0));
              return next;
            }

            if (payload.eventType === 'UPDATE') {
              const updated = payload.new as Visit;
              return oldVisits.map((v) => (v.id === updated.id ? { ...v, ...updated } : v));
            }

            if (payload.eventType === 'DELETE') {
              const deletedId = (payload.old as any)?.id;
              if (!deletedId) return oldVisits;
              return oldVisits.filter((v) => v.id !== deletedId);
            }

            return oldVisits;
          }
        );

        triggerVisitInvalidation();
      }
    );

    // ── 2. PATIENTS (Live Patient Registration & Updates) ──
    channel.on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'patients' },
      (payload) => {
        setLastSyncedAt(new Date());

        queryClient.setQueriesData<Patient[]>(
          { queryKey: ['patients'] },
          (oldPatients) => {
            if (!oldPatients) return oldPatients;

            if (payload.eventType === 'INSERT') {
              const newPat = payload.new as Patient;
              if (oldPatients.some((p) => p.id === newPat.id)) return oldPatients;
              return [newPat, ...oldPatients];
            }

            if (payload.eventType === 'UPDATE') {
              const updated = payload.new as Patient;
              return oldPatients.map((p) => (p.id === updated.id ? { ...p, ...updated } : p));
            }

            if (payload.eventType === 'DELETE') {
              const deletedId = (payload.old as any)?.id;
              if (!deletedId) return oldPatients;
              return oldPatients.filter((p) => p.id !== deletedId);
            }

            return oldPatients;
          }
        );

        triggerPatientInvalidation();
      }
    );

    // Debounce prescription invalidation by 150ms so multi-item batches settle before refetches
    let rxDebounceTimer: any = null;
    const triggerRxInvalidation = () => {
      if (rxDebounceTimer) clearTimeout(rxDebounceTimer);
      rxDebounceTimer = setTimeout(() => {
        setLastSyncedAt(new Date());
        queryClient.invalidateQueries({ queryKey: queryKeys.prescriptions.all });
        queryClient.invalidateQueries({ queryKey: queryKeys.visits.all });
      }, 150);
    };

    // ── 3. PRESCRIPTIONS (Doctor Finalize -> Instant Prescription Sync) ──
    channel.on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'prescriptions' },
      (payload) => {
        setLastSyncedAt(new Date());

        if (payload.eventType === 'INSERT' || payload.eventType === 'UPDATE') {
          const newRx = payload.new as Prescription;
          queryClient.setQueriesData<Prescription[]>(
            { queryKey: ['prescriptions'] },
            (oldRx) => {
              if (!oldRx) return [newRx];
              const idx = oldRx.findIndex((p) => p.id === newRx.id);
              if (idx >= 0) {
                const next = [...oldRx];
                next[idx] = { ...newRx, items: newRx.items || next[idx].items || [] };
                return next;
              }
              return [newRx, ...oldRx];
            }
          );
        } else if (payload.eventType === 'DELETE' && (payload.old as any)?.id) {
          const delId = (payload.old as any).id;
          queryClient.setQueriesData<Prescription[]>(
            { queryKey: ['prescriptions'] },
            (oldRx) => (oldRx ? oldRx.filter((p) => p.id !== delId) : [])
          );
        }

        triggerRxInvalidation();
      }
    );

    channel.on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'prescription_items' },
      (payload) => {
        setLastSyncedAt(new Date());

        if (payload.eventType === 'INSERT' || payload.eventType === 'UPDATE') {
          const item = payload.new as PrescriptionItem;
          if (item?.prescription_id) {
            queryClient.setQueriesData<Prescription[]>(
              { queryKey: ['prescriptions'] },
              (oldRx) => {
                if (!oldRx) return oldRx;
                return oldRx.map((p) => {
                  if (p.id !== item.prescription_id) return p;
                  const existingItems = p.items || [];
                  const idx = existingItems.findIndex((it) => it.id === item.id);
                  let updatedItems: PrescriptionItem[];
                  if (idx >= 0) {
                    updatedItems = [...existingItems];
                    updatedItems[idx] = { ...updatedItems[idx], ...item };
                  } else {
                    updatedItems = [...existingItems, item];
                  }
                  return { ...p, items: updatedItems };
                });
              }
            );
          }
        }

        triggerRxInvalidation();
      }
    );

    channel.on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'lab_test_orders' },
      () => {
        triggerRxInvalidation();
      }
    );

    // ── 5. STAFF PROFILES & DOCTORS ──
    channel.on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'user_profiles' },
      () => {
        setLastSyncedAt(new Date());
        queryClient.invalidateQueries({ queryKey: queryKeys.users.all });
        queryClient.invalidateQueries({ queryKey: queryKeys.doctors.all });
      }
    );

    channel.on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'doctors' },
      () => {
        setLastSyncedAt(new Date());
        queryClient.invalidateQueries({ queryKey: queryKeys.doctors.all });
      }
    );

    // ── 7. WARDS, BEDS & ADMISSIONS ──
    channel.on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'wards' },
      () => {
        setLastSyncedAt(new Date());
        queryClient.invalidateQueries({ queryKey: queryKeys.wards.all });
      }
    );

    channel.on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'beds' },
      () => {
        setLastSyncedAt(new Date());
        queryClient.invalidateQueries({ queryKey: queryKeys.beds.all });
        queryClient.invalidateQueries({ queryKey: queryKeys.wards.all });
      }
    );

    channel.on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'admissions' },
      () => {
        setLastSyncedAt(new Date());
        queryClient.invalidateQueries({ queryKey: queryKeys.admissions.all });
        queryClient.invalidateQueries({ queryKey: queryKeys.beds.all });
      }
    );

    // ── 8. HOSPITAL SETTINGS ──
    channel.on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'hospital_settings' },
      () => {
        setLastSyncedAt(new Date());
        queryClient.invalidateQueries({ queryKey: queryKeys.settings.current });
      }
    );

    // ── 9. CROSS-DESK FOLLOW-UP REMINDERS ──
    channel.on(
      'broadcast',
      { event: 'follow_up_reminder_updated' },
      ({ payload }: any) => {
        const updated = payload?.reminder as FollowUpReminder | undefined;
        setLastSyncedAt(new Date());
        if (updated?.visit_id) {
          queryClient.setQueryData<FollowUpReminder[]>(
            queryKeys.followUpReminders.all,
            (old = []) => {
              const idx = old.findIndex((r) => r.visit_id === updated.visit_id);
              if (idx >= 0) {
                const next = [...old];
                next[idx] = updated;
                return next;
              }
              return [updated, ...old];
            }
          );
        } else {
          queryClient.invalidateQueries({ queryKey: queryKeys.followUpReminders.all });
        }
      }
    );

    channel.on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'follow_up_reminders' },
      () => {
        setLastSyncedAt(new Date());
        queryClient.invalidateQueries({ queryKey: queryKeys.followUpReminders.all });
      }
    );

    let watchdogTimer: ReturnType<typeof setTimeout> | null = null;

    const handleLifecycleEvent = (subStatus: string) => {
      if (isDisposed) return;

      if (
        subStatus === 'SUBSCRIBED' ||
        subStatus === 'CHANNEL_ERROR' ||
        subStatus === 'CLOSED' ||
        subStatus === 'TIMED_OUT'
      ) {
        if (watchdogTimer) {
          clearTimeout(watchdogTimer);
          watchdogTimer = null;
        }
      }

      const online = typeof navigator === 'undefined' ? true : navigator.onLine;
      const transition = computeSubscriptionTransition(subStatus, online, retryCountRef.current);

      if (subStatus === 'SUBSCRIBED') {
        activeRealtimeChannel = channel;
        retryCountRef.current = 0;
        clearRetryTimer();
        updateStatus('connected');
        setLastSyncedAt(new Date());
        return;
      }

      if (activeRealtimeChannel === channel) {
        activeRealtimeChannel = null;
      }

      if (transition.shouldScheduleRetry) {
        if (!retryTimerRef.current) {
          retryCountRef.current = transition.nextRetryAttempt;
          updateStatus(transition.status);
          if (transition.retryDelayMs !== null) {
            retryTimerRef.current = setTimeout(() => {
              retryTimerRef.current = null;
              if (typeof navigator !== 'undefined' && !navigator.onLine) {
                updateStatus('offline');
                return;
              }
              setConnectionEpoch((prev) => prev + 1);
            }, transition.retryDelayMs);
          }
        }
        return;
      }

      retryCountRef.current = transition.nextRetryAttempt;
      updateStatus(transition.status);
    };

    watchdogTimer = setTimeout(() => {
      watchdogTimer = null;
      if (!isDisposed && activeRealtimeChannel !== channel) {
        handleLifecycleEvent('TIMED_OUT');
      }
    }, REALTIME_SUBSCRIBE_TIMEOUT_MS);

    // Subscribe to channel and handle connection state
    channel.subscribe((subStatus) => {
      handleLifecycleEvent(subStatus);
    });

    return () => {
      isDisposed = true;
      if (watchdogTimer) clearTimeout(watchdogTimer);
      if (visitDebounceTimer) clearTimeout(visitDebounceTimer);
      if (patientDebounceTimer) clearTimeout(patientDebounceTimer);
      if (rxDebounceTimer) clearTimeout(rxDebounceTimer);
      if (activeRealtimeChannel === channel) {
        activeRealtimeChannel = null;
      }
      void supabase.removeChannel(channel);
    };
  }, [queryClient, connectionEpoch, clearRetryTimer, updateStatus]);

  const reconnect = useCallback(() => {
    triggerReconnect({ refetch: true, resetRetries: true });
  }, [triggerReconnect]);

  return (
    <RealtimeContext.Provider value={{ status, lastSyncedAt, reconnect, broadcast: broadcastChange }}>
      {children}
    </RealtimeContext.Provider>
  );
}
