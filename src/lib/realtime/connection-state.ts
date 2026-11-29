export type ConnectionStatus = 'connected' | 'reconnecting' | 'offline';

export type SubscriptionEventStatus =
  | 'SUBSCRIBED'
  | 'TIMED_OUT'
  | 'CHANNEL_ERROR'
  | 'CLOSED'
  | string;

export const REALTIME_MAX_SILENT_RETRIES = 2;
export const REALTIME_BASE_RETRY_MS = 1500;
export const REALTIME_MAX_RETRY_MS = 20000;
export const REALTIME_SUBSCRIBE_TIMEOUT_MS = 12000;

export interface SubscriptionTransition {
  status: ConnectionStatus;
  shouldScheduleRetry: boolean;
  nextRetryAttempt: number;
  retryDelayMs: number | null;
}

/**
 * Exponential backoff delay for Supabase Realtime channel reconnect attempts.
 */
export function computeReconnectDelayMs(attempt: number): number {
  const safeAttempt = Math.max(0, Math.floor(attempt));
  return Math.min(REALTIME_MAX_RETRY_MS, REALTIME_BASE_RETRY_MS * Math.pow(2, safeAttempt));
}

/**
 * Keeps brief transient drops in amber "Connecting..." during initial retries
 * when the browser reports online, switching to red "Disconnected" only if
 * offline or after repeated live reconnect failures.
 */
export function resolveDisconnectStatus(isOnline: boolean, retryAttempt: number): ConnectionStatus {
  if (!isOnline) {
    return 'offline';
  }
  return retryAttempt >= REALTIME_MAX_SILENT_RETRIES ? 'offline' : 'reconnecting';
}

/**
 * Computes the next ConnectionIndicator state and reconnect schedule from a
 * Supabase Realtime channel lifecycle callback.
 */
export function computeSubscriptionTransition(
  subStatus: SubscriptionEventStatus,
  isOnline: boolean,
  currentRetryAttempt: number
): SubscriptionTransition {
  if (subStatus === 'SUBSCRIBED') {
    return {
      status: 'connected',
      shouldScheduleRetry: false,
      nextRetryAttempt: 0,
      retryDelayMs: null,
    };
  }

  if (!isOnline) {
    return {
      status: 'offline',
      shouldScheduleRetry: false,
      nextRetryAttempt: currentRetryAttempt,
      retryDelayMs: null,
    };
  }

  if (subStatus === 'TIMED_OUT' || subStatus === 'CHANNEL_ERROR' || subStatus === 'CLOSED') {
    const nextRetryAttempt = currentRetryAttempt + 1;
    return {
      status: resolveDisconnectStatus(true, currentRetryAttempt),
      shouldScheduleRetry: true,
      nextRetryAttempt,
      retryDelayMs: computeReconnectDelayMs(currentRetryAttempt),
    };
  }

  return {
    status: 'reconnecting',
    shouldScheduleRetry: false,
    nextRetryAttempt: currentRetryAttempt,
    retryDelayMs: null,
  };
}

/**
 * Checks whether public Supabase client credentials are configured so Realtime
 * does not continuously retry against placeholder endpoints.
 */
export function isSupabaseClientConfigured(): boolean {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const key = (
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  )?.trim();

  return Boolean(url && key && url !== 'your-supabase-url' && !url.includes('placeholder'));
}
