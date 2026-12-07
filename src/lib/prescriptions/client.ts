import type {
  AllergyStatus,
  DosageFormCategory,
  PatientAllergyRecord,
  PrescriptionLifecycleStatus,
  PrescriptionRevisionRecord,
  PrescriptionTemplateRecord,
  StructuredPrescriptionPayload,
  VerifiedMedicineProduct,
} from './types';
import type { Prescription } from '../types/database';

export async function savePrescriptionApi(
  payload: StructuredPrescriptionPayload
): Promise<{
  prescription: Prescription;
  rxNumber: string;
  status: PrescriptionLifecycleStatus;
  deduplicated?: boolean;
}> {
  const response = await fetch('/api/prescriptions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify(payload),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data?.error || 'Unable to save prescription.');
  }
  return data;
}

export async function lifecyclePrescriptionApi(
  id: string,
  action: 'review' | 'finalise' | 'amend' | 'cancel',
  options: { reason?: string; payload?: StructuredPrescriptionPayload }
): Promise<{
  prescription?: Prescription;
  rxNumber?: string;
  status?: PrescriptionLifecycleStatus;
}> {
  const response = await fetch(`/api/prescriptions/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify({
      action,
      reason: options.reason,
      payload: options.payload,
    }),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data?.error || 'Unable to update prescription lifecycle.');
  }
  return data;
}

export async function fetchPrescriptionDetailsApi(id: string): Promise<{
  prescription: Prescription;
  revisions: PrescriptionRevisionRecord[];
}> {
  const response = await fetch(`/api/prescriptions/${encodeURIComponent(id)}`, {
    method: 'GET',
    credentials: 'include',
    cache: 'no-store',
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data?.error || 'Unable to load prescription details.');
  }
  return data;
}

export async function fetchPatientAllergiesApi(patientId: string): Promise<{
  status: AllergyStatus;
  allergies: PatientAllergyRecord[];
}> {
  const response = await fetch(`/api/patients/${encodeURIComponent(patientId)}/allergies`, {
    method: 'GET',
    credentials: 'include',
    cache: 'no-store',
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    return { status: 'not_recorded', allergies: [] };
  }
  return {
    status: data.status || 'not_recorded',
    allergies: Array.isArray(data.allergies) ? data.allergies : [],
  };
}

export async function savePatientAllergiesApi(
  patientId: string,
  status: AllergyStatus,
  allergies: Array<{ allergenName: string; reaction?: string; severity: 'mild' | 'moderate' | 'severe' }>
): Promise<{ status: AllergyStatus; allergies: PatientAllergyRecord[] }> {
  const response = await fetch(`/api/patients/${encodeURIComponent(patientId)}/allergies`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify({ status, allergies }),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data?.error || 'Unable to save patient allergies.');
  }
  return data;
}

export async function fetchTemplatesApi(): Promise<PrescriptionTemplateRecord[]> {
  const response = await fetch('/api/prescriptions/templates', {
    method: 'GET',
    credentials: 'include',
    cache: 'no-store',
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok || !Array.isArray(data?.templates)) return [];
  return data.templates;
}

export async function saveTemplateApi(input: {
  name: string;
  template_type: 'prescription' | 'advice' | 'restriction';
  diagnosis?: string;
  diagnosis_type?: 'provisional' | 'confirmed';
  advice?: string;
  activity_restrictions?: string;
  items_snapshot: any[];
  lab_tests: string[];
}): Promise<PrescriptionTemplateRecord> {
  const response = await fetch('/api/prescriptions/templates', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify(input),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok || !data?.template) {
    throw new Error(data?.error || 'Unable to save template.');
  }
  return data.template;
}

export async function deleteTemplateApi(id: string): Promise<void> {
  const response = await fetch(`/api/prescriptions/templates?id=${encodeURIComponent(id)}`, {
    method: 'DELETE',
    credentials: 'include',
  });
  if (!response.ok) {
    const data = await response.json().catch(() => ({}));
    throw new Error(data?.error || 'Unable to delete template.');
  }
}

export async function fetchSavedMedicinesApi(): Promise<VerifiedMedicineProduct[]> {
  const response = await fetch('/api/medicines', {
    method: 'GET',
    credentials: 'include',
    cache: 'no-store',
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok || !Array.isArray(data?.medicines)) return [];
  return data.medicines;
}

export async function saveMedicineToDatabaseApi(input: {
  displayName: string;
  dosageForm: DosageFormCategory;
  genericName?: string;
  brandName?: string;
}): Promise<{ medicine: VerifiedMedicineProduct; alreadyExisted?: boolean }> {
  const response = await fetch('/api/medicines', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify(input),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok || !data?.medicine) {
    throw new Error(data?.error || 'Unable to save medicine to database.');
  }
  return data;
}

export async function deleteSavedMedicineApi(id: string): Promise<void> {
  const response = await fetch(`/api/medicines?id=${encodeURIComponent(id)}`, {
    method: 'DELETE',
    credentials: 'include',
  });
  if (!response.ok) {
    const data = await response.json().catch(() => ({}));
    throw new Error(data?.error || 'Unable to delete medicine.');
  }
}
