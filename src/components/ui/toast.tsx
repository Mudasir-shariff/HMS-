'use client';

import { createContext, useCallback, useContext, useState, ReactNode } from 'react';
import { AlertCircle, CheckCircle, Info, X } from 'lucide-react';
import { clsx } from 'clsx';

export type ToastVariant = 'success' | 'error' | 'info';

export interface ToastItem {
  id: string;
  message: string;
  variant: ToastVariant;
  sticky?: boolean;
}

interface ToastContextValue {
  toasts: ToastItem[];
  showToast: (message: string, variant?: ToastVariant, options?: { sticky?: boolean; durationMs?: number }) => string;
  success: (message: string) => string;
  error: (message: string, options?: { sticky?: boolean }) => string;
  info: (message: string) => string;
  dismissToast: (id: string) => void;
}

const ToastContext = createContext<ToastContextValue>({
  toasts: [],
  showToast: () => '',
  success: () => '',
  error: () => '',
  info: () => '',
  dismissToast: () => {},
});

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const showToast = useCallback(
    (
      message: string,
      variant: ToastVariant = 'info',
      options?: { sticky?: boolean; durationMs?: number }
    ) => {
      const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      const isSticky = options?.sticky ?? variant === 'error';

      setToasts((prev) => [...prev.slice(-3), { id, message, variant, sticky: isSticky }]);

      if (!isSticky) {
        const delay = options?.durationMs ?? 4500;
        setTimeout(() => {
          setToasts((prev) => prev.filter((t) => t.id !== id));
        }, delay);
      }
      return id;
    },
    []
  );

  const success = useCallback((msg: string) => showToast(msg, 'success'), [showToast]);
  const error = useCallback(
    (msg: string, options?: { sticky?: boolean }) =>
      showToast(msg, 'error', { sticky: options?.sticky ?? true }),
    [showToast]
  );
  const info = useCallback((msg: string) => showToast(msg, 'info'), [showToast]);

  return (
    <ToastContext.Provider value={{ toasts, showToast, success, error, info, dismissToast }}>
      {children}
      {toasts.length > 0 && (
        <div
          className="fixed bottom-20 lg:bottom-5 right-4 left-4 sm:left-auto z-[60] flex flex-col gap-2 sm:w-[380px] pointer-events-none no-print"
          aria-live="polite"
        >
          {toasts.map((t) => (
            <div
              key={t.id}
              role={t.variant === 'error' ? 'alert' : 'status'}
              aria-live={t.variant === 'error' ? 'assertive' : 'polite'}
              className={clsx(
                'pointer-events-auto rounded-[var(--r-tile)] px-3.5 py-3 shadow-xl border flex items-start gap-2.5 text-xs font-medium',
                t.variant === 'success' && 'bg-[var(--green-900)] text-white border-[var(--green-700)]',
                t.variant === 'info' && 'bg-white text-[var(--text-strong)] border-[var(--line-soft)]',
                t.variant === 'error' && 'bg-[var(--danger-bg)] text-[var(--danger-text)] border-[var(--danger)]'
              )}
            >
              {t.variant === 'success' && <CheckCircle size={16} className="shrink-0 mt-0.5 text-[var(--green-300)]" />}
              {t.variant === 'info' && <Info size={16} className="shrink-0 mt-0.5 text-[var(--info)]" />}
              {t.variant === 'error' && <AlertCircle size={16} className="shrink-0 mt-0.5 text-[var(--danger)]" />}
              <span className="flex-1 leading-relaxed">{t.message}</span>
              <button
                type="button"
                onClick={() => dismissToast(t.id)}
                aria-label="Dismiss notification"
                className={clsx(
                  'p-0.5 rounded transition-colors shrink-0 cursor-pointer',
                  t.variant === 'success'
                    ? 'text-white/80 hover:text-white'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-strong)]'
                )}
              >
                <X size={14} />
              </button>
            </div>
          ))}
        </div>
      )}
    </ToastContext.Provider>
  );
}

export function useToast() {
  return useContext(ToastContext);
}
