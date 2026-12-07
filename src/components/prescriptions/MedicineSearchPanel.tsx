'use client';

import { useMemo, useRef, useState } from 'react';
import { Check, ChevronDown, Plus, Search, Star, Clock, TrendingUp, X } from 'lucide-react';
import { clsx } from 'clsx';
import { Button, Dialog } from '@/components/ui';
import { CATEGORY_CONFIG } from '@/lib/prescriptions/category-config';
import { searchFormulary, VERIFIED_FORMULARY } from '@/lib/prescriptions/formulary';
import {
  DOSAGE_FORM_CATEGORIES,
  type DosageFormCategory,
  type VerifiedMedicineProduct,
} from '@/lib/prescriptions/types';

interface MedicineSearchPanelProps {
  addedDrugIds: string[];
  recentDrugIds: string[];
  frequentDrugIds: string[];
  favouriteDrugIds: string[];
  onToggleFavourite: (drugId: string) => void;
  onSelectProduct: (product: VerifiedMedicineProduct) => void;
  onAddCustom: (name: string, dosageForm: DosageFormCategory) => void;
  disabled?: boolean;
}

export function MedicineSearchPanel({
  addedDrugIds,
  recentDrugIds,
  frequentDrugIds,
  favouriteDrugIds,
  onToggleFavourite,
  onSelectProduct,
  onAddCustom,
  disabled = false,
}: MedicineSearchPanelProps) {
  const [query, setQuery] = useState('');
  const [strengthFilter, setStrengthFilter] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<DosageFormCategory | 'all'>('all');
  const [quickMode, setQuickMode] = useState<'all' | 'favourites' | 'frequent' | 'recent'>('all');
  const [open, setOpen] = useState(false);
  const [highlightedIdx, setHighlightedIdx] = useState(0);

  const [showCustomModal, setShowCustomModal] = useState(false);
  const [customName, setCustomName] = useState('');
  const [customForm, setCustomForm] = useState<DosageFormCategory>('tablet');

  const inputRef = useRef<HTMLInputElement>(null);

  const results = useMemo(() => {
    let base = searchFormulary(query, categoryFilter, strengthFilter);
    if (quickMode === 'favourites') {
      base = base.filter((p) => favouriteDrugIds.includes(p.id));
    } else if (quickMode === 'frequent') {
      const rank = new Map(frequentDrugIds.map((id, idx) => [id, idx]));
      base = base
        .filter((p) => rank.has(p.id))
        .sort((a, b) => (rank.get(a.id) ?? 999) - (rank.get(b.id) ?? 999));
    } else if (quickMode === 'recent') {
      const rank = new Map(recentDrugIds.map((id, idx) => [id, idx]));
      base = base
        .filter((p) => rank.has(p.id))
        .sort((a, b) => (rank.get(a.id) ?? 999) - (rank.get(b.id) ?? 999));
    }
    return base.slice(0, 60);
  }, [query, categoryFilter, strengthFilter, quickMode, favouriteDrugIds, frequentDrugIds, recentDrugIds]);

  function handleSelect(product: VerifiedMedicineProduct) {
    const hadTextSearch = query.trim().length > 0;
    onSelectProduct(product);
    setQuery('');
    if (hadTextSearch) {
      setOpen(false);
    }
    setHighlightedIdx(0);
    inputRef.current?.focus();
  }

  const categoryCounts = useMemo(() => {
    const counts = new Map<DosageFormCategory, number>();
    for (const p of VERIFIED_FORMULARY) {
      counts.set(p.dosageForm, (counts.get(p.dosageForm) || 0) + 1);
    }
    return counts;
  }, []);

  const orderedCategories = useMemo(
    () => [
      ...DOSAGE_FORM_CATEGORIES.filter((c) => (categoryCounts.get(c) || 0) > 0),
      ...DOSAGE_FORM_CATEGORIES.filter((c) => (categoryCounts.get(c) || 0) === 0),
    ],
    [categoryCounts]
  );

  return (
    <div className="space-y-2.5">
      {/* Always-Visible Category Quick Tabs (Populated Categories First, Custom Entry Ready) */}
      <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
        <button
          type="button"
          disabled={disabled}
          onClick={() => {
            setCategoryFilter('all');
            setQuickMode('all');
            setOpen(true);
          }}
          className={clsx(
            'px-2.5 py-1.5 rounded-[var(--r-pill)] text-[11px] font-semibold border shrink-0 cursor-pointer transition-colors',
            categoryFilter === 'all' && open
              ? 'bg-[var(--green-900)] text-white border-[var(--green-900)]'
              : 'bg-[var(--bg-tile)] text-[var(--text-strong)] border-[var(--line-soft)] hover:border-[var(--green-600)]'
          )}
        >
          All ({VERIFIED_FORMULARY.length})
        </button>
        {orderedCategories.map((cat) => {
          const count = categoryCounts.get(cat) || 0;
          return (
            <button
              key={cat}
              type="button"
              disabled={disabled}
              onClick={() => {
                setCategoryFilter(cat);
                setQuickMode('all');
                setOpen(true);
              }}
              className={clsx(
                'px-2.5 py-1.5 rounded-[var(--r-pill)] text-[11px] font-semibold border shrink-0 cursor-pointer transition-colors',
                categoryFilter === cat && open
                  ? 'bg-[var(--green-900)] text-white border-[var(--green-900)]'
                  : 'bg-white text-[var(--text-body)] border-[var(--line-soft)] hover:border-[var(--green-600)] hover:text-[var(--green-900)]'
              )}
            >
              {CATEGORY_CONFIG[cat].label}
              {count > 0 ? ` (${count})` : ''}
            </button>
          );
        })}
      </div>

      {/* Quick Filter Strips: All / Favourites / Frequently Prescribed / Recent + Custom Button */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 flex-wrap">
          {[
            { id: 'all', label: 'Verified List', icon: null },
            { id: 'favourites', label: `Favourites (${favouriteDrugIds.length})`, icon: <Star size={12} /> },
            { id: 'frequent', label: 'Frequent', icon: <TrendingUp size={12} /> },
            { id: 'recent', label: 'Recent', icon: <Clock size={12} /> },
          ].map((m) => (
            <button
              key={m.id}
              type="button"
              disabled={disabled}
              onClick={() => {
                setQuickMode(m.id as any);
                setOpen(true);
              }}
              className={clsx(
                'px-2.5 py-1 rounded-[var(--r-pill)] text-[11px] font-semibold border inline-flex items-center gap-1 transition-colors cursor-pointer',
                quickMode === m.id
                  ? 'bg-[var(--sage-100)] text-[var(--green-900)] border-[var(--green-700)]'
                  : 'bg-white text-[var(--text-muted)] border-[var(--line-soft)] hover:text-[var(--text-strong)]'
              )}
            >
              {m.icon}
              <span>{m.label}</span>
            </button>
          ))}
        </div>

        <Button
          type="button"
          size="sm"
          variant="secondary"
          icon={<Plus size={13} />}
          disabled={disabled}
          onClick={() => {
            setCustomName(query);
            if (categoryFilter !== 'all') setCustomForm(categoryFilter);
            setShowCustomModal(true);
          }}
        >
          Custom Medication
        </Button>
      </div>

      {/* Search Bar + Strength Filter */}
      <div>
        <div className="flex flex-col sm:flex-row gap-2">
          <div className="relative flex-1">
            <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--text-faint)]" />
            <input
              ref={inputRef}
              type="text"
              disabled={disabled}
              value={query}
              onFocus={() => setOpen(true)}
              onChange={(e) => {
                setQuery(e.target.value);
                setOpen(true);
                setHighlightedIdx(0);
              }}
              onKeyDown={(e) => {
                if (!open && e.key === 'ArrowDown') {
                  setOpen(true);
                  return;
                }
                if (e.key === 'ArrowDown') {
                  e.preventDefault();
                  setHighlightedIdx((p) => (results.length > 0 ? (p + 1) % results.length : 0));
                } else if (e.key === 'ArrowUp') {
                  e.preventDefault();
                  setHighlightedIdx((p) => (results.length > 0 ? (p - 1 + results.length) % results.length : 0));
                } else if (e.key === 'Enter' && open && results[highlightedIdx]) {
                  e.preventDefault();
                  handleSelect(results[highlightedIdx]);
                } else if (e.key === 'Escape') {
                  setOpen(false);
                }
              }}
              placeholder="Search brand, generic name, active ingredient, or form (e.g. Aceclofenac, Monocef, Budecort)..."
              className="h-11 w-full rounded-[var(--r-control)] bg-white border border-[var(--line-soft)] pl-10 pr-16 text-base sm:text-xs focus:outline-none focus:border-[var(--green-600)]"
            />
            <div className="absolute right-2 top-1/2 -translate-y-1/2 flex items-center gap-1">
              {query && (
                <button
                  type="button"
                  onClick={() => {
                    setQuery('');
                    inputRef.current?.focus();
                  }}
                  aria-label="Clear search"
                  className="p-1.5 text-[var(--text-muted)] hover:text-[var(--text-strong)] cursor-pointer"
                >
                  <X size={14} />
                </button>
              )}
              <button
                type="button"
                onClick={() => setOpen((o) => !o)}
                aria-label="Toggle medication catalog"
                className="p-1.5 text-[var(--text-muted)] hover:text-[var(--text-strong)] cursor-pointer"
              >
                <ChevronDown size={15} className={clsx('transition-transform', open && 'rotate-180')} />
              </button>
            </div>
          </div>

          <input
            type="text"
            disabled={disabled}
            value={strengthFilter}
            onChange={(e) => {
              setStrengthFilter(e.target.value);
              setOpen(true);
            }}
            placeholder="Strength (e.g. 500mg)"
            aria-label="Filter by strength"
            className="h-11 sm:w-36 rounded-[var(--r-control)] bg-white border border-[var(--line-soft)] px-3 text-base sm:text-xs"
          />
        </div>

        {/* Inline Expandable Results Picker (Never Overlaps Added Cards Below) */}
        {open && (
          <div className="mt-2 bg-white rounded-[var(--r-tile)] shadow-xs border border-[var(--line-soft)] overflow-hidden">
            <div className="px-3 py-2 border-b border-[var(--line-soft)] bg-[var(--bg-card)] flex items-center justify-between gap-2 text-[11px]">
              <span className="font-semibold text-[var(--text-muted)]">
                {categoryFilter === 'all' ? 'All Dosage Forms' : CATEGORY_CONFIG[categoryFilter].label} ·{' '}
                {results.length} item{results.length === 1 ? '' : 's'} shown (click to add)
              </span>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="px-2.5 py-0.5 rounded bg-white border border-[var(--line-soft)] text-[var(--text-strong)] font-semibold hover:bg-[var(--bg-tile)] cursor-pointer"
              >
                Done / Hide
              </button>
            </div>

            <div className="max-h-72 overflow-y-auto divide-y divide-[var(--line-soft)]">
              {results.length === 0 ? (
                <div className="p-4 text-center space-y-2 text-xs text-[var(--text-muted)]">
                  <p>No verified medication matched your filter.</p>
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    icon={<Plus size={13} />}
                    onClick={() => {
                      setCustomName(query);
                      if (categoryFilter !== 'all') setCustomForm(categoryFilter);
                      setOpen(false);
                      setShowCustomModal(true);
                    }}
                  >
                    Add &quot;{query || 'Custom Medicine'}&quot; as Custom Entry
                  </Button>
                </div>
              ) : (
                results.map((product, idx) => {
                  const isAdded = addedDrugIds.includes(product.id);
                  const isFav = favouriteDrugIds.includes(product.id);
                  return (
                    <div
                      key={product.id}
                      onMouseEnter={() => setHighlightedIdx(idx)}
                      onClick={() => handleSelect(product)}
                      className={clsx(
                        'px-3.5 py-2.5 flex items-center justify-between gap-2 cursor-pointer text-xs transition-colors',
                        idx === highlightedIdx ? 'bg-[var(--sage-100)]' : 'hover:bg-[var(--bg-tile)]'
                      )}
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-semibold text-[var(--text-strong)]">
                            {product.displayName}
                          </span>
                          <span className="text-[10px] uppercase font-bold px-1.5 py-0.5 rounded bg-slate-100 text-slate-700">
                            {CATEGORY_CONFIG[product.dosageForm].label}
                          </span>
                          {product.allowedRoutes.length === 1 && (
                            <span className="text-[10px] text-[var(--text-muted)]">
                              · {product.allowedRoutes[0]}
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-[var(--text-muted)] truncate">
                          Generic: {product.genericName}
                          {product.brandName ? ` · Brand: ${product.brandName}` : ''}
                          {product.strengthValue ? ` · ${product.strengthValue}${product.strengthUnit || ''}` : ''}
                        </p>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onToggleFavourite(product.id);
                          }}
                          aria-label={isFav ? 'Remove from favourites' : 'Add to favourites'}
                          className={clsx(
                            'p-1.5 rounded hover:bg-white cursor-pointer',
                            isFav ? 'text-amber-500' : 'text-slate-300 hover:text-amber-500'
                          )}
                        >
                          <Star size={14} fill={isFav ? 'currentColor' : 'none'} />
                        </button>
                        {isAdded ? (
                          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                            <Check size={12} /> Added
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[var(--green-800)] bg-white px-2 py-0.5 rounded border border-[var(--line-soft)]">
                            <Plus size={12} /> Add
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        )}
      </div>

      {/* Custom Medication Dialog */}
      <Dialog
        open={showCustomModal}
        onClose={() => setShowCustomModal(false)}
        title="Add Custom Medication"
        description="Custom entries are marked unverified and require explicit dose, route, and schedule entry."
        maxWidth="md"
      >
        <div className="space-y-4 text-xs">
          <div>
            <label htmlFor="custom-med-name" className="block text-[11px] font-semibold text-[var(--text-strong)] mb-1">
              Medicine Name *
            </label>
            <input
              id="custom-med-name"
              type="text"
              value={customName}
              onChange={(e) => setCustomName(e.target.value)}
              placeholder="e.g. Inj. Tetanus Toxoid 0.5ml"
              className="h-11 w-full rounded-[var(--r-control)] border border-[var(--line-soft)] px-3 text-sm sm:text-xs"
            />
          </div>

          <div>
            <label htmlFor="custom-med-form" className="block text-[11px] font-semibold text-[var(--text-strong)] mb-1">
              Dosage Form Category *
            </label>
            <select
              id="custom-med-form"
              value={customForm}
              onChange={(e) => setCustomForm(e.target.value as DosageFormCategory)}
              className="h-11 w-full rounded-[var(--r-control)] border border-[var(--line-soft)] bg-white px-3 text-sm sm:text-xs"
            >
              {DOSAGE_FORM_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {CATEGORY_CONFIG[c].label}
                </option>
              ))}
            </select>
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-[var(--line-soft)]">
            <Button type="button" size="sm" variant="secondary" onClick={() => setShowCustomModal(false)}>
              Cancel
            </Button>
            <Button
              type="button"
              size="sm"
              variant="primary"
              disabled={!customName.trim()}
              onClick={() => {
                onAddCustom(customName.trim(), customForm);
                setCustomName('');
                setShowCustomModal(false);
              }}
            >
              Add to Prescription
            </Button>
          </div>
        </div>
      </Dialog>
    </div>
  );
}
