'use client';

import { clsx } from 'clsx';
import { ReactNode, useRef } from 'react';
import { X } from 'lucide-react';

/* ── Stat tile (nested inside a card) ── */

interface StatTileProps {
  icon: ReactNode;
  label: string;
  value: string | number;
  className?: string;
}

export function StatTile({ icon, label, value, className }: StatTileProps) {
  return (
    <div
      className={clsx(
        'bg-[var(--bg-card)] border border-[var(--line-soft)] rounded-[var(--r-tile)] p-4 flex flex-col items-center gap-2 shadow-2xs',
        className
      )}
    >
      <div className="flex items-center justify-center h-10 w-10 rounded-full border border-[var(--sage-200)] bg-[var(--sage-100)]">
        <span className="text-[var(--green-900)]">{icon}</span>
      </div>
      <p className="text-sm font-semibold text-[var(--text-strong)]">{label}</p>
      <p className="text-sm text-[var(--text-muted)] font-medium">{value}</p>
    </div>
  );
}

/* ── Avatar ── */

interface AvatarProps {
  name: string;
  imageUrl?: string;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

export function Avatar({ name, imageUrl, size = 'md', className }: AvatarProps) {
  const sizeMap = { sm: 'h-8 w-8 text-xs', md: 'h-9 w-9 text-sm', lg: 'h-10 w-10 text-sm' };
  const initials = name
    .split(' ')
    .map((n) => n[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();

  return imageUrl ? (
    <img
      src={imageUrl}
      alt={name}
      className={clsx('rounded-full object-cover border border-[var(--line-soft)]', sizeMap[size], className)}
    />
  ) : (
    <div
      className={clsx(
        'rounded-full flex items-center justify-center font-bold tracking-tight',
        'bg-[var(--sage-100)] border border-[var(--sage-200)] text-[var(--green-900)]',
        sizeMap[size],
        className
      )}
    >
      {initials}
    </div>
  );
}

/* ── Empty state ── */

interface EmptyStateProps {
  icon: ReactNode;
  title: string;
  description?: string;
  action?: ReactNode;
}

export function EmptyState({ icon, title, description, action }: EmptyStateProps) {
  return (
    <div className="flex flex-col items-center justify-center py-12 px-4 text-center">
      <div className="flex items-center justify-center h-12 w-12 rounded-full bg-[var(--sage-100)] border border-[var(--sage-200)] text-[var(--green-900)] mb-3 shadow-2xs">
        {icon}
      </div>
      <h3 className="text-sm font-semibold text-[var(--text-strong)] mb-1 font-[family-name:var(--font-heading)]">{title}</h3>
      {description && (
        <p className="text-xs text-[var(--text-muted)] max-w-[280px] mb-4 leading-relaxed">{description}</p>
      )}
      {action}
    </div>
  );
}

/* ── Search input ── */

interface SearchInputProps {
  value: string;
  onChange: (value: string) => void;
  onClear?: () => void;
  placeholder?: string;
  className?: string;
  id?: string;
  ariaLabel?: string;
  clearLabel?: string;
}

export function SearchInput({
  value,
  onChange,
  onClear,
  placeholder = 'Search...',
  className,
  id,
  ariaLabel,
  clearLabel = 'Clear search',
}: SearchInputProps) {
  const inputRef = useRef<HTMLInputElement>(null);

  return (
    <div className={clsx('relative', className)}>
      <svg
        className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[var(--text-faint)]"
        fill="none"
        stroke="currentColor"
        viewBox="0 0 24 24"
        strokeWidth={1.75}
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <circle cx="11" cy="11" r="8" />
        <line x1="21" y1="21" x2="16.65" y2="16.65" />
      </svg>
      <input
        ref={inputRef}
        id={id}
        type="text"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        aria-label={ariaLabel || placeholder}
        className={clsx(
          'h-11 w-full rounded-[var(--r-pill)] bg-white pl-10 text-base sm:text-sm',
          value ? 'pr-10' : 'pr-4',
          'border border-[var(--line-soft)] text-[var(--text-strong)] shadow-2xs',
          'placeholder:text-[var(--text-faint)]',
          'focus:outline-none focus:border-[var(--green-600)] focus:ring-2 focus:ring-[rgba(13,148,136,0.25)]',
          'transition-all duration-150'
        )}
      />
      {value && (
        <button
          type="button"
          onClick={() => {
            onChange('');
            onClear?.();
            inputRef.current?.focus();
          }}
          aria-label={clearLabel}
          title={clearLabel}
          className="absolute right-2 top-1/2 -translate-y-1/2 h-7 w-7 rounded-full flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-strong)] hover:bg-[var(--bg-tile)] transition-colors cursor-pointer"
        >
          <X size={14} />
        </button>
      )}
    </div>
  );
}

