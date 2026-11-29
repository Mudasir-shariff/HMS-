'use client';

import { useState, Suspense, useEffect, useRef } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Eye, EyeOff, ShieldCheck, FileText, PhoneCall } from 'lucide-react';
import Link from 'next/link';
import { useAuth } from '@/lib/auth/context';
import { ROLE_HOME } from '@/lib/auth/roles';
import { BrandLogo } from '@/components/ui/brand-logo';
import { recordAuditLog } from '@/lib/audit/logger';
import type { UserRole } from '@/lib/types/database';

function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const errorParam = searchParams.get('error');
  const { signIn, user, loading: authLoading } = useAuth();

  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [loading, setLoading] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<{ username?: string; password?: string }>({});
  const usernameRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);
  const [error, setError] = useState<string | null>(
    errorParam === 'account_inactive'
      ? 'This account has been deactivated. Please contact hospital administration.'
      : null
  );

  // Redirect already authenticated staff straight to their department portal
  useEffect(() => {
    if (!authLoading && user && !errorParam) {
      router.replace(ROLE_HOME[user.role] || '/');
    }
  }, [authLoading, user, errorParam, router]);

  async function handleLogin(targetUser: string, targetPass: string) {
    setError(null);
    const cleanUser = targetUser.trim();
    const nextErrors: { username?: string; password?: string } = {};
    if (!cleanUser) nextErrors.username = 'User ID is required.';
    if (!targetPass) nextErrors.password = 'Password is required.';
    setFieldErrors(nextErrors);

    if (Object.keys(nextErrors).length > 0) {
      if (nextErrors.username) usernameRef.current?.focus();
      else if (nextErrors.password) passwordRef.current?.focus();
      return;
    }

    setLoading(true);
    const res = await signIn(cleanUser, targetPass);

    if (!res.success) {
      setError(res.error || 'Invalid user ID or password. Please verify and try again.');
      setLoading(false);
      return;
    }

    recordAuditLog({
      action: 'USER_LOGIN',
      entity_type: 'auth',
      user_name: cleanUser,
      user_role: res.role,
      details: `Successful sign-in as ${res.role || 'staff'} (${cleanUser})`,
    });

    if (res.role) {
      router.push(ROLE_HOME[res.role as UserRole] || '/');
    } else {
      router.push('/');
    }
  }

  return (
    <div className="min-h-dvh bg-[var(--bg-canvas)] flex flex-col items-center justify-center px-4 py-8 sm:py-12">
      <div className="w-full max-w-md">
        {/* Brand */}
        <div className="flex flex-col items-center mb-6 text-center">
          <div className="h-20 w-auto mb-3 flex items-center justify-center p-2 rounded-[var(--r-card)] bg-white border border-[var(--line-soft)] shadow-[var(--shadow-float)]">
            <BrandLogo className="h-16 w-auto object-contain" />
          </div>
          <h1 className="text-2xl font-bold text-[var(--text-strong)] tracking-[-0.02em]">
            RADHA KRISHNA HMS
          </h1>
          <p className="text-xs font-medium text-[var(--text-muted)] mt-1 tracking-wide uppercase">
            Healthcare Management System · Staff Portal
          </p>
          <a
            href="https://opti-x.in"
            target="_blank"
            rel="noopener noreferrer"
            className="text-[11px] font-semibold text-[var(--green-700)] hover:underline mt-1 inline-flex items-center gap-1"
          >
            Crafted by opti-x.in
          </a>
        </div>

        {/* Single Login Card */}
        <div className="bg-[var(--bg-card)] rounded-[var(--r-card)] p-5 sm:p-7 shadow-[var(--shadow-float)] border border-[var(--line-soft)]">
          <h2 className="text-base font-semibold text-[var(--text-strong)] mb-1">
            Hospital Portal Sign In
          </h2>
          <p className="text-xs text-[var(--text-muted)] mb-5">
            Enter your authorized User ID and password to access your department portal.
          </p>

          {error && (
            <div className="bg-[var(--danger-bg)] border border-[var(--danger)] text-xs text-[#C03028] rounded-[var(--r-tile)] px-3.5 py-2.5 mb-4 leading-relaxed font-medium">
              {error}
            </div>
          )}

          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleLogin(username, password);
            }}
            noValidate
            className="flex flex-col gap-4"
          >
            {/* User ID */}
            <div className="flex flex-col gap-1">
              <label htmlFor="username" className="text-xs font-medium text-[var(--text-strong)]">
                User ID *
              </label>
              <input
                ref={usernameRef}
                id="username"
                type="text"
                autoComplete="username"
                autoCapitalize="none"
                spellCheck={false}
                value={username}
                aria-invalid={Boolean(fieldErrors.username)}
                aria-describedby={fieldErrors.username ? 'login-username-err' : undefined}
                onChange={(e) => {
                  setUsername(e.target.value);
                  setFieldErrors((p) => ({ ...p, username: undefined }));
                }}
                placeholder="Enter your User ID"
                required
                className={`h-11 w-full rounded-[var(--r-control)] bg-white border px-3 text-base sm:text-sm text-[var(--text-body)] placeholder:text-[var(--text-faint)] focus:outline-none focus:ring-[3px] focus:ring-[rgba(13,148,136,0.2)] transition-all ${
                  fieldErrors.username ? 'border-[var(--danger)]' : 'border-[var(--line-soft)] focus:border-[var(--green-600)]'
                }`}
              />
              {fieldErrors.username && (
                <p id="login-username-err" role="alert" className="text-[11px] font-medium text-[var(--danger)]">
                  {fieldErrors.username}
                </p>
              )}
            </div>

            {/* Password */}
            <div className="flex flex-col gap-1">
              <label htmlFor="password" className="text-xs font-medium text-[var(--text-strong)]">
                Password *
              </label>
              <div className="relative">
                <input
                  ref={passwordRef}
                  id="password"
                  type={showPw ? 'text' : 'password'}
                  autoComplete="current-password"
                  value={password}
                  aria-invalid={Boolean(fieldErrors.password)}
                  aria-describedby={fieldErrors.password ? 'login-password-err' : undefined}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    setFieldErrors((p) => ({ ...p, password: undefined }));
                  }}
                  placeholder="Enter your password"
                  required
                  className={`h-11 w-full rounded-[var(--r-control)] bg-white border px-3 pr-10 text-base sm:text-sm text-[var(--text-body)] placeholder:text-[var(--text-faint)] focus:outline-none focus:ring-[3px] focus:ring-[rgba(13,148,136,0.2)] transition-all ${
                    fieldErrors.password ? 'border-[var(--danger)]' : 'border-[var(--line-soft)] focus:border-[var(--green-600)]'
                  }`}
                />
                <button
                  type="button"
                  onClick={() => setShowPw((v) => !v)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--text-faint)] hover:text-[var(--text-muted)] p-1.5 cursor-pointer"
                  tabIndex={-1}
                  aria-label={showPw ? 'Hide password' : 'Show password'}
                >
                  {showPw ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
              {fieldErrors.password && (
                <p id="login-password-err" role="alert" className="text-[11px] font-medium text-[var(--danger)]">
                  {fieldErrors.password}
                </p>
              )}
            </div>

            <button
              type="submit"
              disabled={loading}
              className="h-11 w-full rounded-[var(--r-control)] bg-[var(--green-900)] text-white text-sm font-semibold transition-all hover:brightness-[0.94] active:brightness-[0.90] disabled:opacity-60 disabled:cursor-not-allowed flex items-center justify-center gap-2 mt-2 shadow-xs cursor-pointer min-h-[44px]"
            >
              {loading && (
                <span className="h-4 w-4 rounded-full border-2 border-white border-t-transparent animate-spin" />
              )}
              Sign In to Portal
            </button>
          </form>
        </div>

        {/* Support Helpdesk Box */}
        <div className="bg-white rounded-[var(--r-card)] p-4 mt-5 border border-[var(--line-soft)] shadow-xs text-xs">
          <p className="font-semibold text-[var(--green-900)] flex items-center gap-1.5 mb-1.5 text-xs">
            <PhoneCall size={14} className="text-[var(--green-700)]" />
            Support & Technical Helpdesk
          </p>
          <div className="space-y-1.5 text-[11px] text-[var(--text-muted)]">
            <div className="flex items-center justify-between">
              <span className="font-medium text-[var(--text-strong)]">Helpline:</span>
              <a href="tel:8123649448" className="font-bold text-[var(--green-800)] hover:underline">
                8123649448
              </a>
            </div>
            <div className="flex items-center justify-between text-[10px] text-[var(--text-muted)]">
              <span>Calling Hours:</span>
              <span className="font-medium">9:00 PM – 10:00 PM (Night)</span>
            </div>
            <div className="flex flex-col sm:flex-row sm:items-center justify-between border-t border-[var(--line-soft)] pt-1.5 gap-1">
              <span className="font-medium text-[var(--text-strong)]">Email:</span>
              <a
                href="mailto:hello@opti-x.in"
                className="font-medium text-[var(--green-800)] hover:underline break-all text-right sm:text-left"
              >
                hello@opti-x.in
              </a>
            </div>
          </div>
        </div>

        {/* Footer links */}
        <div className="flex items-center justify-center gap-4 mt-6 text-xs text-[var(--text-muted)]">
          <Link
            href="/privacy-policy"
            className="hover:text-[var(--text-strong)] hover:underline flex items-center gap-1"
          >
            <FileText size={12} />
            Privacy Policy
          </Link>
          <span>·</span>
          <Link
            href="/terms-and-conditions"
            className="hover:text-[var(--text-strong)] hover:underline flex items-center gap-1"
          >
            <ShieldCheck size={12} />
            Terms & Conditions
          </Link>
        </div>

        {/* Creator Attribution */}
        <div className="text-center mt-5 text-[11px] text-[var(--text-muted)]">
          Developed & Engineered by{' '}
          <a
            href="https://opti-x.in"
            target="_blank"
            rel="noopener noreferrer"
            className="font-bold text-[var(--green-800)] hover:underline"
          >
            opti-x.in
          </a>
        </div>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[var(--bg-canvas)]" />}>
      <LoginForm />
    </Suspense>
  );
}
