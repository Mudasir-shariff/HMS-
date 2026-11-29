import { describe, it, expect } from 'vitest';
import {
  computeReconnectDelayMs,
  computeSubscriptionTransition,
  resolveDisconnectStatus,
  REALTIME_BASE_RETRY_MS,
  REALTIME_MAX_RETRY_MS,
} from '../src/lib/realtime/connection-state';

describe('Realtime connection state & reconnect transitions', () => {
  it('computes bounded exponential backoff delays', () => {
    expect(computeReconnectDelayMs(0)).toBe(REALTIME_BASE_RETRY_MS);
    expect(computeReconnectDelayMs(1)).toBe(3000);
    expect(computeReconnectDelayMs(2)).toBe(6000);
    expect(computeReconnectDelayMs(3)).toBe(12000);
    expect(computeReconnectDelayMs(4)).toBe(REALTIME_MAX_RETRY_MS);
    expect(computeReconnectDelayMs(10)).toBe(REALTIME_MAX_RETRY_MS);
  });

  it('keeps initial online drops in amber reconnecting before showing red offline', () => {
    expect(resolveDisconnectStatus(true, 0)).toBe('reconnecting');
    expect(resolveDisconnectStatus(true, 1)).toBe('reconnecting');
    expect(resolveDisconnectStatus(true, 2)).toBe('offline');
    expect(resolveDisconnectStatus(false, 0)).toBe('offline');
  });

  it('resets retry counter when SUBSCRIBED and schedules retries on transient errors while online', () => {
    const firstDrop = computeSubscriptionTransition('CLOSED', true, 0);
    expect(firstDrop).toEqual({
      status: 'reconnecting',
      shouldScheduleRetry: true,
      nextRetryAttempt: 1,
      retryDelayMs: 1500,
    });

    const secondDrop = computeSubscriptionTransition('CHANNEL_ERROR', true, 1);
    expect(secondDrop).toEqual({
      status: 'reconnecting',
      shouldScheduleRetry: true,
      nextRetryAttempt: 2,
      retryDelayMs: 3000,
    });

    const thirdDrop = computeSubscriptionTransition('TIMED_OUT', true, 2);
    expect(thirdDrop).toEqual({
      status: 'offline',
      shouldScheduleRetry: true,
      nextRetryAttempt: 3,
      retryDelayMs: 6000,
    });

    const recovered = computeSubscriptionTransition('SUBSCRIBED', true, 3);
    expect(recovered).toEqual({
      status: 'connected',
      shouldScheduleRetry: false,
      nextRetryAttempt: 0,
      retryDelayMs: null,
    });
  });

  it('shows offline immediately without scheduling futile retries when browser is offline', () => {
    const offlineDrop = computeSubscriptionTransition('CLOSED', false, 0);
    expect(offlineDrop).toEqual({
      status: 'offline',
      shouldScheduleRetry: false,
      nextRetryAttempt: 0,
      retryDelayMs: null,
    });
  });
});
