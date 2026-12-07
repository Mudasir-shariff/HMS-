'use client';

import { useState } from 'react';
import { BookmarkPlus, Copy, Trash2 } from 'lucide-react';
import { Button, Dialog } from '@/components/ui';
import { convertDbItemToStructured, formatStructuredMedicationRow } from '@/lib/prescriptions/formatting';
import type { Prescription } from '@/lib/types/database';
import type { PrescriptionTemplateRecord, StructuredMedicationItem } from '@/lib/prescriptions/types';

interface PreviousRxModalProps {
  open: boolean;
  onClose: () => void;
  previousPrescriptions: Prescription[];
  onCopyItemsForReview: (rx: Prescription, items: StructuredMedicationItem[]) => void;
}

export function PreviousRxModal({
  open,
  onClose,
  previousPrescriptions,
  onCopyItemsForReview,
}: PreviousRxModalProps) {
  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Previous Prescriptions"
      description="Inspect past patient prescriptions. Copying items flags each item for mandatory clinical review."
      maxWidth="lg"
    >
      <div className="space-y-3 max-h-[65vh] overflow-y-auto text-xs">
        {previousPrescriptions.length === 0 ? (
          <p className="text-center py-8 text-[var(--text-muted)]">
            No previous prescriptions found for this patient.
          </p>
        ) : (
          previousPrescriptions.map((rx) => {
            const structuredItems: StructuredMedicationItem[] = (rx.items || []).map((it: any) =>
              it.dosageForm ? it : convertDbItemToStructured(it)
            );
            return (
              <div
                key={rx.id}
                className="rounded-[var(--r-tile)] border border-[var(--line-soft)] bg-[var(--bg-tile)] p-3.5 space-y-2"
              >
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div>
                    <p className="font-bold text-[var(--text-strong)]">
                      {new Date(rx.created_at).toLocaleDateString('en-IN', {
                        day: '2-digit',
                        month: 'short',
                        year: 'numeric',
                      })}{' '}
                      {rx.rx_number ? `· ${rx.rx_number}` : ''}
                    </p>
                    {rx.diagnosis && (
                      <p className="text-[11px] text-[var(--text-muted)]">Diagnosis: {rx.diagnosis}</p>
                    )}
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    icon={<Copy size={12} />}
                    onClick={() => {
                      onCopyItemsForReview(rx, structuredItems);
                      onClose();
                    }}
                  >
                    Copy &amp; Review
                  </Button>
                </div>

                {structuredItems.length > 0 && (
                  <div className="bg-white rounded border border-[var(--line-soft)] p-2 space-y-1">
                    {structuredItems.map((it, idx) => {
                      const row = formatStructuredMedicationRow(it);
                      return (
                        <p key={it.id || idx} className="text-[11px]">
                          <strong>{idx + 1}. {row.medicineAndStrength}</strong> — {row.prescribedDose} · {row.frequencyAndTiming} · {row.routeAndInstructions} · {row.duration}
                        </p>
                      );
                    })}
                  </div>
                )}

                {rx.notes && (
                  <p className="text-[11px] text-[var(--text-muted)] italic">Advice: {rx.notes}</p>
                )}
              </div>
            );
          })
        )}
      </div>
    </Dialog>
  );
}

interface TemplatesModalProps {
  open: boolean;
  onClose: () => void;
  templates: PrescriptionTemplateRecord[];
  onApplyTemplate: (tpl: PrescriptionTemplateRecord) => void;
  onSaveCurrentAsTemplate: (name: string, templateType: 'prescription' | 'advice' | 'restriction') => Promise<void>;
  onDeleteTemplate: (id: string) => Promise<void>;
}

export function DoctorTemplatesModal({
  open,
  onClose,
  templates,
  onApplyTemplate,
  onSaveCurrentAsTemplate,
  onDeleteTemplate,
}: TemplatesModalProps) {
  const [name, setName] = useState('');
  const [templateType, setTemplateType] = useState<'prescription' | 'advice' | 'restriction'>('prescription');
  const [saving, setSaving] = useState(false);

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Doctor-Defined Templates"
      description="Save reusable prescription, advice, or activity-restriction templates. Applied items always require review."
      maxWidth="lg"
    >
      <div className="space-y-4 text-xs">
        {/* Save New Template */}
        <div className="rounded-[var(--r-tile)] border border-[var(--line-soft)] bg-[var(--bg-tile)] p-3 space-y-2.5">
          <p className="font-bold text-[var(--text-strong)] flex items-center gap-1.5">
            <BookmarkPlus size={14} /> Save Current Consultation as Template
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Template name (e.g. Post-Op Knee Advice, Acute Sprain Protocol)"
              className="sm:col-span-6 h-10 rounded-[var(--r-control)] border border-[var(--line-soft)] bg-white px-2.5 text-base sm:text-xs"
            />
            <select
              value={templateType}
              onChange={(e) => setTemplateType(e.target.value as any)}
              className="sm:col-span-3 h-10 rounded-[var(--r-control)] border border-[var(--line-soft)] bg-white px-2 text-base sm:text-xs"
            >
              <option value="prescription">Full Rx Template</option>
              <option value="advice">Advice Template</option>
              <option value="restriction">Restriction Template</option>
            </select>
            <Button
              type="button"
              size="sm"
              loading={saving}
              disabled={!name.trim() || saving}
              className="sm:col-span-3 h-10 justify-center"
              onClick={async () => {
                setSaving(true);
                try {
                  await onSaveCurrentAsTemplate(name.trim(), templateType);
                  setName('');
                } finally {
                  setSaving(false);
                }
              }}
            >
              Save Template
            </Button>
          </div>
        </div>

        {/* Saved Templates List */}
        <div className="space-y-2 max-h-[45vh] overflow-y-auto">
          {templates.length === 0 ? (
            <p className="text-center py-6 text-[var(--text-muted)]">
              No doctor-defined templates saved yet.
            </p>
          ) : (
            templates.map((tpl) => (
              <div
                key={tpl.id}
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 rounded-[var(--r-tile)] border border-[var(--line-soft)] bg-white p-3"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <p className="font-bold text-[var(--text-strong)]">{tpl.name}</p>
                    <span className="text-[10px] uppercase font-bold px-1.5 py-0.5 rounded bg-[var(--sage-100)] text-[var(--green-900)]">
                      {tpl.template_type}
                    </span>
                  </div>
                  <p className="text-[11px] text-[var(--text-muted)] truncate">
                    {tpl.items_snapshot?.length ? `${tpl.items_snapshot.length} items · ` : ''}
                    {tpl.diagnosis || tpl.advice || tpl.activity_restrictions || 'Reusable clinical protocol'}
                  </p>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    onClick={() => {
                      onApplyTemplate(tpl);
                      onClose();
                    }}
                  >
                    Apply
                  </Button>
                  <button
                    type="button"
                    onClick={() => onDeleteTemplate(tpl.id)}
                    aria-label={`Delete template ${tpl.name}`}
                    className="h-8 w-8 flex items-center justify-center rounded bg-[var(--danger-bg)] text-[var(--danger)] cursor-pointer"
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </Dialog>
  );
}
