'use client';

import { useMemo, useRef, useState } from 'react';
import { Check, ChevronDown, Database, Plus, Search, Trash2, X } from 'lucide-react';
import { clsx } from 'clsx';
import { Button, Dialog } from '@/components/ui';
import { CATEGORY_CONFIG } from '@/lib/prescriptions/category-config';
import {
  mergeFormularyProducts,
  searchFormulary,
} from '@/lib/prescriptions/formulary';
import {
  CLINIC_DOSAGE_FORM_CATEGORIES,
  type DosageFormCategory,
  type VerifiedMedicineProduct,
} from '@/lib/prescriptions/types';

interface MedicineSearchPanelProps {
  addedDrugIds: string[];
  savedCatalog?: VerifiedMedicineProduct[];
  onSelectProduct: (product: VerifiedMedicineProduct) => void;
  onAddCustom: (name: string, dosageForm: DosageFormCategory) => void;
  onSaveToDatabase?: (input: {
    displayName: string;
    dosageForm: DosageFormCategory;
    genericName?: string;
  }) => Promise<VerifiedMedicineProduct>;
  onDeleteFromDatabase?: (id: string) => Promise<void>;
  disabled?: boolean;
}

export function MedicineSearchPanel({
  addedDrugIds,
  savedCatalog = [],
  onSelectProduct,
  onAddCustom,
  onSaveToDatabase,
  onDeleteFromDatabase,
  disabled = false,
}: MedicineSearchPanelProps) {
  const [query, setQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<DosageFormCategory | 'all'>('all');
  const [open, setOpen] = useState(false);
  const [highlightedIdx, setHighlightedIdx] = useState(0);

  const [showCustomModal, setShowCustomModal] = useState(false);
  const [customName, setCustomName] = useState('');
  const [customForm, setCustomForm] = useState<DosageFormCategory>('tablet');
  const [customGeneric, setCustomGeneric] = useState('');
  const [savePermanently, setSavePermanently] = useState(true);
  const [isSavingMed, setIsSavingMed] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);
  const [deletingMedId, setDeletingMedId] = useState<string | null>(null);

  const inputRef = useRef<HTMLInputElement>(null);

  const mergedCatalog = useMemo(
    () => mergeFormularyProducts(savedCatalog),
    [savedCatalog]
  );

  const results = useMemo(
    () => searchFormulary(query, categoryFilter, '', savedCatalog).slice(0, 60),
    [query, categoryFilter, savedCatalog]
  );

  function openAddMedicineModal(prefillName: string) {
    setCustomName(prefillName);
    setCustomGeneric('');
    setSavePermanently(true);
    setModalError(null);
    if (categoryFilter !== 'all') setCustomForm(categoryFilter);
    setShowCustomModal(true);
  }

  async function handleSaveMedicineSubmit() {
    const cleanName = customName.trim();
    if (!cleanName || isSavingMed) return;
    setModalError(null);

    if (savePermanently && onSaveToDatabase) {
      setIsSavingMed(true);
      try {
        const saved = await onSaveToDatabase({
          displayName: cleanName,
          dosageForm: customForm,
          genericName: customGeneric.trim() || undefined,
        });
        onSelectProduct(saved);
        setCustomName('');
        setCustomGeneric('');
        setQuery('');
        setShowCustomModal(false);
      } catch (err: any) {
        setModalError(err?.message || 'Unable to save medicine to database.');
      } finally {
        setIsSavingMed(false);
      }
      return;
    }

    onAddCustom(cleanName, customForm);
    setCustomName('');
    setCustomGeneric('');
    setShowCustomModal(false);
  }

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
    for (const p of mergedCatalog) {
      counts.set(p.dosageForm, (counts.get(p.dosageForm) || 0) + 1);
    }
    return counts;
  }, [mergedCatalog]);

  const visibleCategories = useMemo(
    () => CLINIC_DOSAGE_FORM_CATEGORIES.filter((c) => (categoryCounts.get(c) || 0) > 0),
    [categoryCounts]
  );

  return (
    <div className="space-y-2">
      {/* Compact Category Quick Tabs (Strictly Clinic Formulary Categories) */}
      <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
        <button
          type="button"
          disabled={disabled}
          onClick={() => {
            setCategoryFilter('all');
            setOpen(true);
          }}
          className={clsx(
            'px-3 py-1.5 sm:py-1 min-h-[34px] sm:min-h-0 rounded-[var(--r-pill)] text-xs sm:text-[11px] font-semibold border shrink-0 cursor-pointer transition-colors',
            categoryFilter === 'all' && open
              ? 'bg-[var(--green-900)] text-white border-[var(--green-900)]'
              : 'bg-[var(--bg-tile)] text-[var(--text-strong)] border-[var(--line-soft)] hover:border-[var(--green-600)]'
          )}
        >
          All ({mergedCatalog.length})
        </button>
        {visibleCategories.map((cat) => {
          const count = categoryCounts.get(cat) || 0;
          return (
            <button
              key={cat}
              type="button"
              disabled={disabled}
              onClick={() => {
                setCategoryFilter(cat);
                setOpen(true);
              }}
              className={clsx(
                'px-3 py-1.5 sm:py-1 min-h-[34px] sm:min-h-0 rounded-[var(--r-pill)] text-xs sm:text-[11px] font-semibold border shrink-0 cursor-pointer transition-colors',
                categoryFilter === cat && open
                  ? 'bg-[var(--green-900)] text-white border-[var(--green-900)]'
                  : 'bg-white text-[var(--text-body)] border-[var(--line-soft)] hover:border-[var(--green-600)] hover:text-[var(--green-900)]'
              )}
            >
              {CATEGORY_CONFIG[cat].label} ({count})
            </button>
          );
        })}
      </div>

      {/* Single Search Bar + Compact Custom Button */}
      <div>
        <div className="flex items-center gap-2 min-w-0">
          <div className="relative flex-1 min-w-0">
            <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-faint)]" />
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
              placeholder="Search medicine or strength (e.g. Dolo 650, Monocef)..."
              className="h-11 sm:h-10 w-full min-w-0 rounded-[var(--r-control)] bg-white border border-[var(--line-soft)] pl-9 pr-14 text-base sm:text-xs focus:outline-none focus:border-[var(--green-600)]"
            />
            <div className="absolute right-1.5 top-1/2 -translate-y-1/2 flex items-center gap-0.5">
              {query && (
                <button
                  type="button"
                  onClick={() => {
                    setQuery('');
                    inputRef.current?.focus();
                  }}
                  aria-label="Clear search"
                  className="p-1.5 sm:p-1 text-[var(--text-muted)] hover:text-[var(--text-strong)] cursor-pointer"
                >
                  <X size={14} />
                </button>
              )}
              <button
                type="button"
                onClick={() => setOpen((o) => !o)}
                aria-label="Toggle medication catalog"
                className="p-1.5 sm:p-1 text-[var(--text-muted)] hover:text-[var(--text-strong)] cursor-pointer"
              >
                <ChevronDown size={15} className={clsx('transition-transform', open && 'rotate-180')} />
              </button>
            </div>
          </div>

          <Button
            type="button"
            size="sm"
            variant="secondary"
            icon={<Plus size={13} />}
            disabled={disabled}
            className="shrink-0 h-11 sm:h-9 px-3"
            onClick={() => openAddMedicineModal(query)}
          >
            <span className="sm:hidden">Add Med</span>
            <span className="hidden sm:inline">Add Medicine</span>
          </Button>
        </div>

        {/* Inline Expandable Results Picker */}
        {open && (
          <div className="mt-1.5 bg-white rounded-[var(--r-tile)] shadow-xs border border-[var(--line-soft)] overflow-hidden">
            <div className="px-3 py-1.5 border-b border-[var(--line-soft)] bg-[var(--bg-card)] flex items-center justify-between gap-2 text-[11px]">
              <span className="font-semibold text-[var(--text-muted)]">
                {categoryFilter === 'all' ? 'All Medicines' : CATEGORY_CONFIG[categoryFilter].label} ·{' '}
                {results.length} item{results.length === 1 ? '' : 's'}
              </span>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="px-2 py-0.5 rounded bg-white border border-[var(--line-soft)] text-[var(--text-strong)] font-semibold hover:bg-[var(--bg-tile)] cursor-pointer"
              >
                Done
              </button>
            </div>

            <div className="max-h-56 overflow-y-auto divide-y divide-[var(--line-soft)]">
              {results.length === 0 ? (
                <div className="p-3 text-center space-y-1.5 text-xs text-[var(--text-muted)]">
                  <p>No medicine matched your search.</p>
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    icon={<Plus size={13} />}
                    onClick={() => {
                      setOpen(false);
                      openAddMedicineModal(query);
                    }}
                  >
                    Add &quot;{query || 'New Medicine'}&quot; to Database
                  </Button>
                </div>
              ) : (
                results.map((product, idx) => {
                  const isAdded = addedDrugIds.includes(product.id);
                  return (
                    <div
                      key={product.id}
                      onMouseEnter={() => setHighlightedIdx(idx)}
                      onClick={() => handleSelect(product)}
                      className={clsx(
                        'px-3 py-2.5 sm:py-1.5 min-h-[44px] sm:min-h-0 flex items-center justify-between gap-2 cursor-pointer text-xs transition-colors',
                        idx === highlightedIdx ? 'bg-[var(--sage-100)]' : 'hover:bg-[var(--bg-tile)]'
                      )}
                    >
                      <div className="flex items-center gap-1.5 flex-wrap min-w-0 flex-1">
                        <span className="font-semibold text-[var(--text-strong)] break-words leading-snug">
                          {product.displayName}
                        </span>
                        <span className="text-[10px] uppercase font-bold px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 shrink-0">
                          {CATEGORY_CONFIG[product.dosageForm].shortLabel}
                        </span>
                        {product.isCustomDb && (
                          <span className="inline-flex items-center gap-0.5 text-[10px] font-semibold px-1.5 py-0.5 rounded bg-sky-50 text-sky-800 border border-sky-200 shrink-0">
                            <Database size={9} /> Saved
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        {product.isCustomDb && onDeleteFromDatabase && (
                          <button
                            type="button"
                            disabled={deletingMedId === product.id}
                            aria-label={`Remove ${product.displayName} from database`}
                            title="Remove from saved database"
                            onClick={async (e) => {
                              e.stopPropagation();
                              setDeletingMedId(product.id);
                              try {
                                await onDeleteFromDatabase(product.id);
                              } finally {
                                setDeletingMedId(null);
                              }
                            }}
                            className="p-1.5 sm:p-1 rounded text-[var(--text-faint)] hover:text-red-600 hover:bg-red-50 transition-colors cursor-pointer disabled:opacity-50"
                          >
                            <Trash2 size={12} />
                          </button>
                        )}
                        {isAdded ? (
                          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200 shrink-0">
                            <Check size={11} /> Added
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[var(--green-800)] bg-white px-2 py-0.5 rounded border border-[var(--line-soft)] shrink-0">
                            <Plus size={11} /> Add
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

      {/* Add Medicine Dialog (Save permanently to DB + add to Rx) */}
      <Dialog
        open={showCustomModal}
        onClose={() => !isSavingMed && setShowCustomModal(false)}
        title="Add Medicine"
        maxWidth="md"
      >
        <div className="space-y-3 text-xs">
          <div>
            <label htmlFor="custom-med-name" className="block text-[11px] font-semibold text-[var(--text-strong)] mb-1">
              Medicine Name &amp; Strength *
            </label>
            <input
              id="custom-med-name"
              type="text"
              value={customName}
              onChange={(e) => setCustomName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && customName.trim() && !isSavingMed) {
                  e.preventDefault();
                  void handleSaveMedicineSubmit();
                }
              }}
              placeholder="e.g. Tab. Amoxicillin 500mg or Crocin 650mg"
              className="h-11 sm:h-10 w-full rounded-[var(--r-control)] border border-[var(--line-soft)] px-3 text-base sm:text-xs"
            />
          </div>

          <div>
            <label htmlFor="custom-med-form" className="block text-[11px] font-semibold text-[var(--text-strong)] mb-1">
              Category / Dosage Form *
            </label>
            <select
              id="custom-med-form"
              value={customForm}
              onChange={(e) => setCustomForm(e.target.value as DosageFormCategory)}
              className="h-11 sm:h-10 w-full rounded-[var(--r-control)] border border-[var(--line-soft)] bg-white px-3 text-base sm:text-xs"
            >
              {CLINIC_DOSAGE_FORM_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {CATEGORY_CONFIG[c].label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="custom-med-generic" className="block text-[11px] font-semibold text-[var(--text-strong)] mb-1">
              Generic / Composition (Optional)
            </label>
            <input
              id="custom-med-generic"
              type="text"
              value={customGeneric}
              onChange={(e) => setCustomGeneric(e.target.value)}
              placeholder="e.g. Amoxicillin (auto-detected if left blank)"
              className="h-11 sm:h-10 w-full rounded-[var(--r-control)] border border-[var(--line-soft)] px-3 text-base sm:text-xs"
            />
          </div>

          {onSaveToDatabase && (
            <label className="flex items-start gap-2.5 rounded-[var(--r-tile)] border border-[var(--line-soft)] bg-[var(--bg-tile)] px-3 py-2.5 cursor-pointer">
              <input
                type="checkbox"
                checked={savePermanently}
                onChange={(e) => setSavePermanently(e.target.checked)}
                className="mt-0.5 h-4 w-4 rounded border-[var(--line-soft)] accent-[var(--green-800)]"
              />
              <span>
                <span className="block text-xs font-semibold text-[var(--text-strong)]">
                  Save permanently to hospital medicine database
                </span>
                <span className="block text-[11px] text-[var(--text-muted)]">
                  Stays saved in the {CATEGORY_CONFIG[customForm].label} catalog for all future prescriptions.
                </span>
              </span>
            </label>
          )}

          {modalError && (
            <div className="rounded-[var(--r-tile)] border border-red-200 bg-red-50 px-3 py-2 text-[11px] text-red-700">
              {modalError}
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2 border-t border-[var(--line-soft)]">
            <Button
              type="button"
              size="sm"
              variant="secondary"
              disabled={isSavingMed}
              onClick={() => setShowCustomModal(false)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              size="sm"
              variant="primary"
              disabled={!customName.trim() || isSavingMed}
              onClick={() => void handleSaveMedicineSubmit()}
            >
              {isSavingMed
                ? 'Saving...'
                : savePermanently && onSaveToDatabase
                ? 'Save to DB & Add'
                : 'Add to Prescription'}
            </Button>
          </div>
        </div>
      </Dialog>
    </div>
  );
}
