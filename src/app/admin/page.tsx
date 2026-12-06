'use client';

import { useState, useMemo, useRef } from 'react';
import {
  Plus,
  Pencil,
  Trash2,
  Shield,
  ShieldCheck,
  UserCheck,
  UserX,
  Stethoscope,
  ClipboardList,
  Users,
  RotateCcw,
  AlertTriangle,
  Printer,
  Calendar,
  FileText,
  Archive,
  RefreshCw,
  Lock,
} from 'lucide-react';
import Link from 'next/link';
import { Card, CardHeader, Button, StatusPill, SearchInput, Avatar, Dialog, useToast } from '@/components/ui';
import { useQueryClient } from '@tanstack/react-query';
import { queryKeys } from '@/lib/query/keys';
import { PageHeader } from '@/components/layout';
import {
  useUserProfiles,
  usePatients,
  useVisits,
  usePrescriptions,
  useDoctors,
  useHospitalSettings,
  useAuditLogs,
  useDeletedPatients,
} from '@/lib/query/hooks';
import type { UserAccount } from '@/lib/types/database';
import {
  pushUserToSupabase,
  deleteUserFromSupabase,
  pushPatientToSupabase,
  deletePatientFromSupabase,
  softDeletePatientInSupabase,
  restorePatientInSupabase,
  deleteVisitFromSupabase,
  deleteVisitsFromSupabase,
  deletePrescriptionFromSupabase,
  purgeAllRecordsFromSupabase,
} from '@/lib/supabase/sync';
import { useAuth } from '@/lib/auth/context';
import { SINGLE_LOGIN_IDS } from '@/lib/auth/roles';
import { getYearMonth, formatMonthName, isOlderThanDays } from '@/lib/utils/date';
import { isValidEmail, isValidIndianPhone, cleanIndianPhone, formatPhoneDisplay, PATIENT_GENDERS, normalizePatientGender } from '@/lib/utils/validation';
import { recordAuditLog } from '@/lib/audit/logger';
import { convertDbItemToStructured, formatStructuredMedicationRow } from '@/lib/prescriptions/formatting';
import type { Patient, Visit, Prescription, UserRole } from '@/lib/types/database';
import { clsx } from 'clsx';

type TabId = 'staff' | 'patients' | 'visits' | 'prescriptions' | 'audit';

const TABS: { id: TabId; label: string; icon: React.ComponentType<{ size?: number; className?: string }> }[] = [
  { id: 'staff', label: 'Staff Logins & Accounts', icon: Users },
  { id: 'patients', label: 'All Patients Database', icon: ClipboardList },
  { id: 'visits', label: 'OPD Visits & Queue', icon: Stethoscope },
  { id: 'prescriptions', label: 'Prescriptions Master', icon: Shield },
  { id: 'audit', label: 'Audit Trail & Activity Log', icon: ShieldCheck },
];

const ROLE_PILL: Record<string, { variant: 'info' | 'success' | 'warning' | 'danger'; label: string }> = {
  admin: { variant: 'danger', label: 'Super Admin' },
  doctor: { variant: 'info', label: 'Doctor' },
  receptionist: { variant: 'success', label: 'Receptionist' },
};

interface DestructiveActionConfig {
  type: 'purge' | 'delete_staff' | 'permanent_delete_patient' | 'delete_visit' | 'delete_rx';
  title: string;
  description: string;
  confirmWord: 'PURGE' | 'DELETE';
  targetId?: string;
  targetName?: string;
}

export default function AdminPage() {
  const queryClient = useQueryClient();
  const toast = useToast();
  const { user: currentUser } = useAuth();
  const { data: users = [] } = useUserProfiles();
  const { data: patients = [] } = usePatients();
  const { data: deletedPatients = [] } = useDeletedPatients();
  const { data: visits = [] } = useVisits();
  const { data: prescriptions = [] } = usePrescriptions();
  const { data: doctors = [] } = useDoctors();
  const { data: auditLogs = [], refetch: refetchAuditLogs } = useAuditLogs();
  const { data: settings = { hospital_name: 'RADHAKRISHNA HOSPITAL' } as any } = useHospitalSettings();

  const [tab, setTab] = useState<TabId>('staff');
  const [search, setSearch] = useState('');

  // Patients subview: active vs trash (soft-delete with 30-day restore window)
  const [patientSubView, setPatientSubView] = useState<'active' | 'trash'>('active');

  // Audit tab filters
  const [auditCategory, setAuditCategory] = useState<'all' | 'auth' | 'staff' | 'patient' | 'prescription' | 'system'>('all');

  // High-security destructive action state (PURGE/DELETE + Admin Password)
  const [destructiveAction, setDestructiveAction] = useState<DestructiveActionConfig | null>(null);
  const [typedConfirmWord, setTypedConfirmWord] = useState('');
  const [adminPassword, setAdminPassword] = useState('');
  const [destructiveError, setDestructiveError] = useState('');
  const [isExecutingDestructive, setIsExecutingDestructive] = useState(false);

  // Soft delete target state (moves patient to trash)
  const [softDeleteTarget, setSoftDeleteTarget] = useState<Patient | null>(null);

  // Inline validation errors and focus management refs
  const [userEditErrors, setUserEditErrors] = useState<{ email?: string; phone?: string }>({});
  const [patientEditErrors, setPatientEditErrors] = useState<{ name?: string; phone?: string }>({});
  const [monthlyDeleteError, setMonthlyDeleteError] = useState('');

  const userEmailInputRef = useRef<HTMLInputElement>(null);
  const userPhoneInputRef = useRef<HTMLInputElement>(null);
  const patientNameInputRef = useRef<HTMLInputElement>(null);
  const patientPhoneInputRef = useRef<HTMLInputElement>(null);
  const monthlyConfirmInputRef = useRef<HTMLInputElement>(null);
  const softDeleteCancelRef = useRef<HTMLButtonElement>(null);
  const destructiveCancelRef = useRef<HTMLButtonElement>(null);
  const monthlyDeleteCancelRef = useRef<HTMLButtonElement>(null);

  // Monthly reporting & cleanup state
  const [selectedMonth, setSelectedMonth] = useState<string>('all'); // 'all' or 'YYYY-MM'
  const [showMonthlyReportModal, setShowMonthlyReportModal] = useState(false);
  const [showMonthlyDeleteModal, setShowMonthlyDeleteModal] = useState(false);
  const [deleteMode, setDeleteMode] = useState<'month' | 'older30'>('month');
  const [deleteConfirmText, setDeleteConfirmText] = useState('');
  const [isDeletingMonthlyData, setIsDeletingMonthlyData] = useState(false);

  // Distinct months from visits
  const availableMonths = useMemo(() => {
    const set = new Set<string>();
    visits.forEach((v) => {
      const ym = getYearMonth(v.created_at);
      if (ym) set.add(ym);
    });
    return Array.from(set).sort().reverse();
  }, [visits]);

  // Visits filtered by selected month
  const visitsForSelectedPeriod = useMemo(() => {
    if (selectedMonth === 'all') return visits;
    return visits.filter((v) => getYearMonth(v.created_at) === selectedMonth);
  }, [visits, selectedMonth]);

  // Statistics for the selected month/period
  const monthStats = useMemo(() => {
    let waiting = 0, consulting = 0, prescribed = 0, dispensed = 0;
    visitsForSelectedPeriod.forEach((v) => {
      if (v.status === 'waiting') waiting++;
      else if (v.status === 'in_consultation') consulting++;
      else if (v.status === 'prescribed') prescribed++;
      else if (v.status === 'dispensed' || v.status === 'completed') dispensed++;
    });
    return {
      total: visitsForSelectedPeriod.length,
      waiting,
      consulting,
      prescribed,
      dispensed,
    };
  }, [visitsForSelectedPeriod]);

  // Count visits older than 30 days
  const visitsOlderThan30Days = useMemo(() => {
    return visits.filter((v) => isOlderThanDays(v.created_at, 30));
  }, [visits]);

  // Modals state
  const [editingUser, setEditingUser] = useState<UserAccount | null>(null);
  const [editingPatient, setEditingPatient] = useState<Patient | null>(null);

  // Filtered staff
  const filteredUsers = users.filter(
    (u) =>
      u.full_name.toLowerCase().includes(search.toLowerCase()) ||
      u.email.toLowerCase().includes(search.toLowerCase()) ||
      u.role.toLowerCase().includes(search.toLowerCase()) ||
      (u.specialization && u.specialization.toLowerCase().includes(search.toLowerCase()))
  );

  // Filtered active patients
  const filteredPatients = patients.filter(
    (p) =>
      p.name.toLowerCase().includes(search.toLowerCase()) ||
      p.phone.includes(search) ||
      p.uhid.toLowerCase().includes(search.toLowerCase())
  );

  // Filtered trash / deleted patients
  const filteredDeletedPatients = deletedPatients.filter(
    (p) =>
      p.name.toLowerCase().includes(search.toLowerCase()) ||
      p.phone.includes(search) ||
      p.uhid.toLowerCase().includes(search.toLowerCase())
  );

  // Filtered audit logs
  const filteredAuditLogs = useMemo(() => {
    return auditLogs.filter((log) => {
      if (auditCategory !== 'all') {
        if (auditCategory === 'auth' && log.action !== 'USER_LOGIN') return false;
        if (auditCategory === 'staff' && !['USER_REGISTERED', 'STAFF_UPDATED', 'STAFF_DELETED'].includes(log.action)) return false;
        if (auditCategory === 'patient' && !['PATIENT_REGISTERED', 'PATIENT_UPDATED', 'PATIENT_SOFT_DELETED', 'PATIENT_RESTORED', 'PATIENT_PERMANENTLY_DELETED'].includes(log.action)) return false;
        if (auditCategory === 'prescription' && !['PRESCRIPTION_ISSUED', 'PRESCRIPTION_UPDATED', 'PRESCRIPTION_DELETED'].includes(log.action)) return false;
        if (auditCategory === 'system' && !['DATABASE_PURGED', 'SYSTEM_PURGE', 'RECORD_DELETED', 'VISIT_DELETED', 'DRUG_DELETED'].includes(log.action)) return false;
      }
      if (!search) return true;
      const s = search.toLowerCase();
      return (
        (log.user_name && log.user_name.toLowerCase().includes(s)) ||
        (log.user_role && log.user_role.toLowerCase().includes(s)) ||
        (log.action && log.action.toLowerCase().includes(s)) ||
        (log.details && log.details.toLowerCase().includes(s)) ||
        (log.entity_type && log.entity_type.toLowerCase().includes(s))
      );
    });
  }, [auditLogs, auditCategory, search]);

  // Filtered visits (strictly sorted by Token ascending)
  const filteredVisits = useMemo(() => {
    return visitsForSelectedPeriod
      .filter((v) => {
        const pat = patients.find((p) => p.id === v.patient_id);
        const doc = doctors.find((d) => d.id === v.doctor_id || d.user_id === v.doctor_id);
        return (
          !search ||
          (pat && pat.name.toLowerCase().includes(search.toLowerCase())) ||
          (doc && (doc.full_name || '').toLowerCase().includes(search.toLowerCase())) ||
          v.visit_number.toLowerCase().includes(search.toLowerCase())
        );
      })
      .sort((a, b) => a.token_number - b.token_number);
  }, [visitsForSelectedPeriod, search, patients, doctors]);

  const [isManualSyncing, setIsManualSyncing] = useState(false);

  async function handleManualSync() {
    setIsManualSyncing(true);
    await queryClient.refetchQueries();
    setIsManualSyncing(false);
  }

  // Handlers for Staff
  async function handleToggleUserActive(user: UserAccount) {
    const updated = { ...user, is_active: !user.is_active };
    await pushUserToSupabase(updated);
    recordAuditLog({
      action: 'STAFF_UPDATED',
      entity_type: 'staff',
      entity_id: user.id,
      user_name: currentUser?.fullName || 'Super Admin',
      user_role: currentUser?.role || 'admin',
      details: `${updated.is_active ? 'Activated' : 'Deactivated'} staff login for ${user.full_name} (${user.email})`,
    });
    queryClient.invalidateQueries({ queryKey: queryKeys.users.all });
    queryClient.invalidateQueries({ queryKey: queryKeys.doctors.all });
  }

  async function handleSaveUserEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!editingUser) return;

    const errs: { email?: string; phone?: string } = {};
    if (!isValidEmail(editingUser.email)) {
      errs.email = 'Please enter a valid email address.';
    }

    const cleanPhone = cleanIndianPhone(editingUser.phone);
    if (editingUser.phone && !isValidIndianPhone(cleanPhone)) {
      errs.phone = 'Enter a valid 10-digit Indian mobile number starting with 6, 7, 8, or 9.';
    }

    setUserEditErrors(errs);
    if (Object.keys(errs).length > 0) {
      if (errs.email) userEmailInputRef.current?.focus();
      else if (errs.phone) userPhoneInputRef.current?.focus();
      return;
    }

    const sanitizedUser: UserAccount = {
      ...editingUser,
      email: editingUser.email.trim().toLowerCase(),
      phone: cleanPhone || undefined,
      specialization: editingUser.role === 'doctor' ? (editingUser.specialization || 'General Medicine') : undefined,
      consultation_room: editingUser.role === 'doctor' ? (editingUser.consultation_room || 'Room 1') : undefined,
      consultation_fee: editingUser.role === 'doctor' ? (Number(editingUser.consultation_fee) || 500) : 0,
      opd_timings: editingUser.role === 'doctor' ? (editingUser.opd_timings || undefined) : undefined,
    };

    await pushUserToSupabase(sanitizedUser);
    recordAuditLog({
      action: 'STAFF_UPDATED',
      entity_type: 'staff',
      entity_id: sanitizedUser.id,
      user_name: currentUser?.fullName || 'Super Admin',
      user_role: currentUser?.role || 'admin',
      details: `Updated staff credentials/profile for ${sanitizedUser.full_name} (${sanitizedUser.role})`,
      new_data: sanitizedUser,
    });
    queryClient.invalidateQueries({ queryKey: queryKeys.users.all });
    queryClient.invalidateQueries({ queryKey: queryKeys.doctors.all });
    toast.success(`Updated account for ${sanitizedUser.full_name}.`);
    setUserEditErrors({});
    setEditingUser(null);
  }

  // Handlers for Patients
  async function handleSavePatientEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!editingPatient) return;

    const errs: { name?: string; phone?: string } = {};
    if (!editingPatient.name.trim()) {
      errs.name = 'Patient name is required.';
    }
    const cleanPhone = cleanIndianPhone(editingPatient.phone);
    if (!isValidIndianPhone(cleanPhone)) {
      errs.phone = 'Enter a valid 10-digit Indian mobile number starting with 6, 7, 8, or 9.';
    }

    setPatientEditErrors(errs);
    if (Object.keys(errs).length > 0) {
      if (errs.name) patientNameInputRef.current?.focus();
      else if (errs.phone) patientPhoneInputRef.current?.focus();
      return;
    }

    const sanitizedPatient: Patient = {
      ...editingPatient,
      name: editingPatient.name.trim(),
      phone: cleanPhone,
    };

    await pushPatientToSupabase(sanitizedPatient);
    recordAuditLog({
      action: 'PATIENT_UPDATED',
      entity_type: 'patient',
      entity_id: sanitizedPatient.id,
      user_name: currentUser?.fullName || 'Super Admin',
      user_role: currentUser?.role || 'admin',
      details: `Updated patient details for ${sanitizedPatient.name} (${sanitizedPatient.uhid})`,
      new_data: sanitizedPatient,
    });
    queryClient.invalidateQueries({ queryKey: queryKeys.patients.all });
    toast.success(`Saved updates for ${sanitizedPatient.name}.`);
    setPatientEditErrors({});
    setEditingPatient(null);
  }

  async function handleConfirmSoftDelete() {
    if (!softDeleteTarget) return;
    const p = softDeleteTarget;
    queryClient.setQueriesData<Patient[]>({ queryKey: queryKeys.patients.all }, (old) =>
      old ? old.filter((x) => x.id !== p.id) : []
    );
    await softDeletePatientInSupabase(p.id);
    recordAuditLog({
      action: 'PATIENT_SOFT_DELETED',
      entity_type: 'patient',
      entity_id: p.id,
      user_name: currentUser?.fullName || 'Super Admin',
      user_role: currentUser?.role || 'admin',
      details: `Moved patient ${p.name} (${p.uhid}) to Trash with 30-day restore window`,
    });
    queryClient.invalidateQueries({ queryKey: queryKeys.patients.all });
    queryClient.invalidateQueries({ queryKey: queryKeys.deletedPatients.all });
    setSoftDeleteTarget(null);
  }

  async function handleRestorePatient(p: Patient) {
    await restorePatientInSupabase(p.id);
    recordAuditLog({
      action: 'PATIENT_RESTORED',
      entity_type: 'patient',
      entity_id: p.id,
      user_name: currentUser?.fullName || 'Super Admin',
      user_role: currentUser?.role || 'admin',
      details: `Restored patient ${p.name} (${p.uhid}) from Trash to Active Patients Database`,
    });
    queryClient.invalidateQueries({ queryKey: queryKeys.patients.all });
    queryClient.invalidateQueries({ queryKey: queryKeys.deletedPatients.all });
  }

  // Monthly bulk delete handler
  async function handleExecuteMonthlyDelete() {
    setMonthlyDeleteError('');
    let targetIds: string[] = [];
    if (deleteMode === 'older30') {
      targetIds = visitsOlderThan30Days.map((v) => v.id);
    } else {
      if (selectedMonth === 'all') {
        setMonthlyDeleteError('Select a specific month from the period dropdown before deleting monthly data.');
        return;
      }
      targetIds = visitsForSelectedPeriod.map((v) => v.id);
    }

    if (targetIds.length === 0) {
      setMonthlyDeleteError('No visits found matching this deletion criterion.');
      return;
    }

    if (deleteConfirmText.trim().toUpperCase() !== 'DELETE') {
      setMonthlyDeleteError('Type DELETE in capital letters to confirm data removal.');
      monthlyConfirmInputRef.current?.focus();
      return;
    }

    setIsDeletingMonthlyData(true);
    try {
      await deleteVisitsFromSupabase(targetIds);
      queryClient.setQueriesData<Visit[]>({ queryKey: queryKeys.visits.all }, (old) =>
        old ? old.filter((v) => !targetIds.includes(v.id)) : []
      );
      recordAuditLog({
        action: 'VISIT_DELETED',
        entity_type: 'visit',
        user_name: currentUser?.fullName || 'Super Admin',
        user_role: currentUser?.role || 'admin',
        details: `Bulk deleted ${targetIds.length} visits for period ${selectedMonth === 'all' ? 'older than 30 days' : selectedMonth}`,
      });
      await queryClient.invalidateQueries({ queryKey: queryKeys.visits.all });
      await queryClient.invalidateQueries({ queryKey: queryKeys.prescriptions.all });
      toast.success(`Removed ${targetIds.length} historical visits.`);
      setShowMonthlyDeleteModal(false);
      setDeleteConfirmText('');
      setMonthlyDeleteError('');
    } catch (err: any) {
      console.error('Failed to delete monthly visits:', err);
      const msg = err?.message || 'Failed to delete visits from database.';
      setMonthlyDeleteError(msg);
      toast.error(msg);
    } finally {
      setIsDeletingMonthlyData(false);
    }
  }

  // Triggers for High-Security Destructive Action Modal (Purge / Permanent Deletions)
  function handlePurgeAll() {
    setDestructiveAction({
      type: 'purge',
      title: 'Purge Hospital Records & Queues',
      description: 'CRITICAL WARNING: This operation will permanently purge all patient records, active OPD visits, tokens, and prescriptions across local cache and Supabase cloud. Master staff logins will be preserved.',
      confirmWord: 'PURGE',
    });
    setTypedConfirmWord('');
    setAdminPassword('');
    setDestructiveError('');
  }

  function promptDeleteUser(u: UserAccount) {
    setDestructiveAction({
      type: 'delete_staff',
      title: `Delete Staff Account: ${u.full_name}`,
      description: `WARNING: Permanently delete login credentials and revoke system access for ${u.full_name} (${u.email}) with role ${u.role}. This action is immediate and cannot be undone.`,
      confirmWord: 'DELETE',
      targetId: u.id,
      targetName: `${u.full_name} (${u.email})`,
    });
    setTypedConfirmWord('');
    setAdminPassword('');
    setDestructiveError('');
  }

  function promptPermanentDeletePatient(p: Patient) {
    setDestructiveAction({
      type: 'permanent_delete_patient',
      title: `Permanently Erase Patient: ${p.name}`,
      description: `CRITICAL WARNING: This will permanently erase patient record ${p.name} (UHID: ${p.uhid}) and all associated historical OPD consultations and prescriptions. This cannot be recovered.`,
      confirmWord: 'DELETE',
      targetId: p.id,
      targetName: `${p.name} (${p.uhid})`,
    });
    setTypedConfirmWord('');
    setAdminPassword('');
    setDestructiveError('');
  }

  function promptDeleteVisit(v: Visit) {
    setDestructiveAction({
      type: 'delete_visit',
      title: `Delete Visit #${v.visit_number}`,
      description: `WARNING: Permanently remove visit #${v.visit_number} (Token #${v.token_number}) from the hospital database.`,
      confirmWord: 'DELETE',
      targetId: v.id,
      targetName: `Visit #${v.visit_number}`,
    });
    setTypedConfirmWord('');
    setAdminPassword('');
    setDestructiveError('');
  }

  function promptDeleteRx(rxId: string) {
    setDestructiveAction({
      type: 'delete_rx',
      title: 'Delete Prescription Record',
      description: 'WARNING: Permanently delete this prescription and all prescribed medicines from the database.',
      confirmWord: 'DELETE',
      targetId: rxId,
      targetName: `Rx #${rxId.slice(0, 8)}`,
    });
    setTypedConfirmWord('');
    setAdminPassword('');
    setDestructiveError('');
  }

  async function executeDestructiveAction() {
    if (!destructiveAction) return;

    if (typedConfirmWord.trim().toUpperCase() !== destructiveAction.confirmWord) {
      setDestructiveError(`Please type ${destructiveAction.confirmWord} in capital letters to confirm.`);
      return;
    }

    const currentAcc = users.find(
      (u) => u.id === currentUser?.id || u.email.toLowerCase() === (currentUser?.email || '').toLowerCase()
    );
    const actualPassword = currentAcc?.password;
    if (actualPassword && adminPassword.trim() !== actualPassword.trim()) {
      setDestructiveError('Incorrect Super Admin password. Action denied.');
      return;
    }
    if (!adminPassword.trim()) {
      setDestructiveError('Admin password is required to authorize this action.');
      return;
    }

    setIsExecutingDestructive(true);
    setDestructiveError('');

    try {
      switch (destructiveAction.type) {
        case 'purge': {
          queryClient.setQueriesData({ queryKey: queryKeys.patients.all }, () => []);
          queryClient.setQueriesData({ queryKey: queryKeys.visits.all }, () => []);
          queryClient.setQueriesData({ queryKey: queryKeys.prescriptions.all }, () => []);
          await purgeAllRecordsFromSupabase();
          recordAuditLog({
            action: 'DATABASE_PURGED',
            entity_type: 'system',
            user_name: currentUser?.fullName || 'Super Admin',
            user_role: currentUser?.role || 'admin',
            details: 'Full system purge executed for all queues, visits, and prescriptions.',
          });
          queryClient.invalidateQueries();
          break;
        }
        case 'delete_staff': {
          const uid = destructiveAction.targetId!;
          queryClient.setQueriesData<any[]>({ queryKey: queryKeys.users.all }, (old) =>
            old ? old.filter((u) => u.id !== uid) : []
          );
          queryClient.setQueriesData<any[]>({ queryKey: queryKeys.doctors.all }, (old) =>
            old ? old.filter((d) => d.id !== uid && d.user_id !== uid) : []
          );
          await deleteUserFromSupabase(uid);
          recordAuditLog({
            action: 'STAFF_DELETED',
            entity_type: 'staff',
            entity_id: uid,
            user_name: currentUser?.fullName || 'Super Admin',
            user_role: currentUser?.role || 'admin',
            details: `Permanently deleted staff login: ${destructiveAction.targetName}`,
          });
          queryClient.invalidateQueries({ queryKey: queryKeys.users.all });
          queryClient.invalidateQueries({ queryKey: queryKeys.doctors.all });
          break;
        }
        case 'permanent_delete_patient': {
          const pid = destructiveAction.targetId!;
          queryClient.setQueriesData<Patient[]>({ queryKey: queryKeys.patients.all }, (old) =>
            old ? old.filter((p) => p.id !== pid) : []
          );
          queryClient.setQueriesData<Visit[]>({ queryKey: queryKeys.visits.all }, (old) =>
            old ? old.filter((v) => v.patient_id !== pid) : []
          );
          await deletePatientFromSupabase(pid);
          recordAuditLog({
            action: 'PATIENT_PERMANENTLY_DELETED',
            entity_type: 'patient',
            entity_id: pid,
            user_name: currentUser?.fullName || 'Super Admin',
            user_role: currentUser?.role || 'admin',
            details: `Permanently destroyed patient record: ${destructiveAction.targetName}`,
          });
          queryClient.invalidateQueries({ queryKey: queryKeys.patients.all });
          queryClient.invalidateQueries({ queryKey: queryKeys.deletedPatients.all });
          queryClient.invalidateQueries({ queryKey: queryKeys.visits.all });
          break;
        }
        case 'delete_visit': {
          const vid = destructiveAction.targetId!;
          queryClient.setQueriesData<Visit[]>({ queryKey: queryKeys.visits.all }, (old) =>
            old ? old.filter((x) => x.id !== vid) : []
          );
          await deleteVisitFromSupabase(vid);
          recordAuditLog({
            action: 'VISIT_DELETED',
            entity_type: 'visit',
            entity_id: vid,
            user_name: currentUser?.fullName || 'Super Admin',
            user_role: currentUser?.role || 'admin',
            details: `Deleted OPD visit ${destructiveAction.targetName}`,
          });
          queryClient.invalidateQueries({ queryKey: queryKeys.visits.all });
          break;
        }
        case 'delete_rx': {
          const rxId = destructiveAction.targetId!;
          queryClient.setQueriesData<Prescription[]>({ queryKey: queryKeys.prescriptions.all }, (old) =>
            old ? old.filter((x) => x.id !== rxId) : []
          );
          await deletePrescriptionFromSupabase(rxId);
          recordAuditLog({
            action: 'PRESCRIPTION_DELETED',
            entity_type: 'prescription',
            entity_id: rxId,
            user_name: currentUser?.fullName || 'Super Admin',
            user_role: currentUser?.role || 'admin',
            details: `Deleted prescription ${destructiveAction.targetName}`,
          });
          queryClient.invalidateQueries({ queryKey: queryKeys.prescriptions.all });
          queryClient.invalidateQueries({ queryKey: queryKeys.visits.all });
          break;
        }
      }
      setDestructiveAction(null);
      setTypedConfirmWord('');
      setAdminPassword('');
    } catch (err: any) {
      setDestructiveError(err?.message || 'Action failed.');
    } finally {
      setIsExecutingDestructive(false);
    }
  }

  return (
    <>
      <div className={showMonthlyReportModal ? 'no-print' : ''}>
        <PageHeader
          title="Super Admin Master Control"
        subtitle="Complete hospital administration: view, edit, and delete all logins, staff, patients, visits, and data"
        action={
          <div className="flex items-center gap-2 flex-wrap">
            <button
              onClick={handleManualSync}
              disabled={isManualSyncing}
              className="flex items-center gap-1.5 h-10 px-3.5 rounded-[var(--r-control)] bg-white border border-[var(--line-soft)] text-xs font-semibold text-[var(--green-800)] hover:bg-[var(--bg-tile)] transition-all shadow-sm"
              title="Force instant sync with Supabase cloud database"
            >
              <RotateCcw size={14} className={isManualSyncing ? 'animate-spin text-[var(--green-600)]' : ''} />
              <span>{isManualSyncing ? 'Syncing...' : 'Sync Database'}</span>
            </button>
            <button
              onClick={handlePurgeAll}
              className="flex items-center gap-1.5 h-10 px-3.5 rounded-[var(--r-control)] bg-white border border-[var(--line-soft)] text-xs font-medium text-[var(--danger)] hover:bg-[var(--danger-bg)] transition-all"
            >
              <Trash2 size={14} />
              Purge Records & Queues
            </button>
            <Link href="/register">
              <Button icon={<Plus size={16} />}>Create Staff Account</Button>
            </Link>
          </div>
        }
      />

      {/* Hospital Stats Master Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5 sm:gap-3 mb-5 sm:mb-6">
        {[
          { label: 'Staff Accounts', value: users.length, color: 'text-[var(--text-strong)]' },
          { label: 'Active Doctors', value: doctors.length, color: 'text-[var(--green-700)]' },
          { label: 'Registered Patients', value: patients.length, color: 'text-[var(--info)]' },
          { label: 'OPD Visits Total', value: visits.length, color: 'text-[var(--text-strong)]' },
          { label: 'Prescriptions Issued', value: prescriptions.length, color: 'text-[#8A6520]' },
        ].map((s) => (
          <div key={s.label} className="bg-[var(--bg-card)] rounded-[var(--r-tile)] p-3 sm:p-4 border border-[var(--line-soft)] flex flex-col justify-between min-h-[88px] sm:min-h-[96px] shadow-2xs">
            <p className={`text-2xl sm:text-3xl font-bold tabular-nums leading-tight ${s.color}`}>{s.value}</p>
            <p className="text-xs font-semibold text-[var(--text-muted)] mt-1 line-clamp-2 leading-snug">{s.label}</p>
          </div>
        ))}
      </div>

      {/* Tabs Header */}
      <div className="flex gap-1.5 bg-white rounded-[var(--r-pill)] p-1.5 w-full sm:w-fit shadow-[var(--shadow-float)] mb-5 sm:mb-6 overflow-x-auto no-scrollbar snap-x border border-[var(--line-soft)]">
        {TABS.map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.id}
              onClick={() => {
                setTab(t.id);
                setSearch('');
              }}
              className={clsx(
                'flex items-center gap-2 flex-shrink-0 px-3.5 sm:px-4 py-2 rounded-[var(--r-pill)] text-xs sm:text-sm font-semibold transition-all shrink-0 min-h-[40px] snap-start touch-manipulation cursor-pointer',
                tab === t.id
                  ? 'bg-[var(--green-900)] text-white shadow-xs'
                  : 'text-[var(--text-body)] hover:bg-[var(--bg-tile)]'
              )}
            >
              <Icon size={14} />
              {t.label}
            </button>
          );
        })}
      </div>

      {/* ────────────────── TAB 1: STAFF LOGINS & ACCOUNTS ────────────────── */}
      {tab === 'staff' && (
        <Card>
          <CardHeader
            title="All Staff Logins & Permissions"
            count={filteredUsers.length}
            action={
              <SearchInput
                value={search}
                onChange={setSearch}
                placeholder="Search staff, role, specialization..."
                className="w-60"
              />
            }
          />

          {filteredUsers.length === 0 ? (
            <div className="text-center py-12 text-xs text-[var(--text-muted)] space-y-2">
              <p>No staff accounts found.</p>
              <Link href="/register" className="inline-block text-[var(--green-700)] font-semibold hover:underline">
                + Register New Staff / Doctor Account
              </Link>
            </div>
          ) : (
            <div className="flex flex-col gap-2.5">
              {filteredUsers.map((u) => {
                const pill = ROLE_PILL[u.role] || { variant: 'info' as const, label: u.role };
                return (
                  <div
                    key={u.id}
                    className={clsx(
                      'flex flex-col sm:flex-row sm:items-center justify-between gap-3.5 rounded-[var(--r-tile)] p-3.5 border transition-all shadow-2xs',
                      u.is_active ? 'bg-[var(--bg-tile)] border-[var(--line-soft)]' : 'bg-red-50/50 border-red-200 opacity-75'
                    )}
                  >
                    <div className="flex items-start sm:items-center gap-3 min-w-0">
                      <Avatar name={u.full_name} size="md" className="shrink-0 hidden xs:flex" />

                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-sm font-semibold text-[var(--text-strong)] leading-tight">{u.full_name}</span>
                          <StatusPill variant={pill.variant} label={pill.label} />
                          {!u.is_active ? (
                            <StatusPill variant="danger" label="Deactivated" />
                          ) : (
                            <span className="text-[10px] bg-green-100 text-green-700 px-2 py-0.5 rounded-full font-medium">
                              Active Login
                            </span>
                          )}
                          {u.id === currentUser?.id && (
                            <span className="text-[10px] bg-blue-100 text-blue-800 px-2 py-0.5 rounded-full font-semibold">
                              Current Session
                            </span>
                          )}
                        </div>

                        <div className="flex items-center gap-x-2 gap-y-0.5 mt-1 text-xs text-[var(--text-muted)] flex-wrap">
                          <span className="font-mono text-[var(--text-strong)]">{u.email}</span>
                          {u.phone && <span>· Phone: {formatPhoneDisplay(u.phone)}</span>}
                          {u.role === 'doctor' && (
                            <>
                              {u.specialization && (
                                <span className="text-[var(--green-700)] font-medium">
                                  · {u.specialization} ({u.consultation_room || 'OPD Room'})
                                </span>
                              )}
                              {u.opd_timings && <span>· Timings: {u.opd_timings}</span>}
                              {u.consultation_fee !== undefined && u.consultation_fee > 0 && (
                                <span className="font-semibold text-[var(--green-800)]">· Fee: ₹{u.consultation_fee}</span>
                              )}
                            </>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Actions: Active/Deactivate, Edit, Delete */}
                    <div className="flex items-center justify-end gap-2 shrink-0 w-full sm:w-auto pt-2.5 sm:pt-0 border-t sm:border-t-0 border-[var(--line-soft)]/60">
                      <button
                        title={u.is_active ? 'Deactivate Login (Block Access)' : 'Activate Login'}
                        onClick={() => handleToggleUserActive(u)}
                        disabled={u.id === currentUser?.id}
                        className={clsx(
                          'h-10 sm:h-8 px-3 sm:px-2.5 flex items-center justify-center gap-1.5 text-xs rounded-[var(--r-control)] font-semibold transition-all disabled:opacity-30 disabled:cursor-not-allowed min-h-[40px] sm:min-h-0',
                          u.is_active
                            ? 'bg-amber-100 text-amber-800 hover:bg-amber-200'
                            : 'bg-green-100 text-green-800 hover:bg-green-200'
                        )}
                      >
                        {u.is_active ? <UserX size={14} /> : <UserCheck size={14} />}
                        <span>{u.is_active ? 'Deactivate' : 'Activate'}</span>
                      </button>

                      <button
                        title="Edit Login Details"
                        onClick={() => setEditingUser({ ...u })}
                        className="h-10 w-10 sm:h-8 sm:w-8 flex items-center justify-center rounded-[var(--r-control)] bg-white border border-[var(--line-soft)] text-[var(--text-strong)] hover:bg-[var(--bg-card)] transition-colors min-h-[40px] min-w-[40px] sm:min-h-0 sm:min-w-0"
                      >
                        <Pencil size={14} />
                      </button>

                      <button
                        title={
                          u.id === currentUser?.id
                            ? 'Cannot delete your active login session'
                            : u.id === SINGLE_LOGIN_IDS.DOCTOR || u.id === SINGLE_LOGIN_IDS.RECEPTIONIST
                            ? 'Canonical hospital portal login cannot be deleted'
                            : 'Delete User Login'
                        }
                        onClick={() => promptDeleteUser(u)}
                        disabled={
                          u.id === currentUser?.id ||
                          u.id === SINGLE_LOGIN_IDS.DOCTOR ||
                          u.id === SINGLE_LOGIN_IDS.RECEPTIONIST
                        }
                        className="h-10 w-10 sm:h-8 sm:w-8 flex items-center justify-center rounded-[var(--r-control)] bg-[var(--danger-bg)] text-[var(--danger)] hover:brightness-95 transition-colors disabled:opacity-30 disabled:cursor-not-allowed min-h-[40px] min-w-[40px] sm:min-h-0 sm:min-w-0"
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </Card>
      )}

      {/* ────────────────── TAB 2: ALL PATIENTS ────────────────── */}
      {tab === 'patients' && (
        <Card>
          <CardHeader
            title="Complete Hospital Patient Registry"
            count={patientSubView === 'active' ? filteredPatients.length : filteredDeletedPatients.length}
            action={
              <SearchInput
                value={search}
                onChange={setSearch}
                placeholder="Search patient, phone, UHID..."
                className="w-60"
              />
            }
          />

          {/* Sub-view switcher: Active Patients vs Trash / 30-Day Restore Window */}
          <div className="flex items-center gap-2 mb-4 p-1 bg-[var(--bg-canvas)] rounded-[var(--r-control)] border border-[var(--line-soft)] w-fit">
            <button
              onClick={() => setPatientSubView('active')}
              className={clsx(
                'px-3.5 py-1.5 rounded-[var(--r-control)] text-xs font-semibold transition-all cursor-pointer',
                patientSubView === 'active'
                  ? 'bg-white text-[var(--text-strong)] shadow-xs'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-strong)]'
              )}
            >
              Active Patients ({filteredPatients.length})
            </button>
            <button
              onClick={() => setPatientSubView('trash')}
              className={clsx(
                'px-3.5 py-1.5 rounded-[var(--r-control)] text-xs font-semibold transition-all flex items-center gap-1.5 cursor-pointer',
                patientSubView === 'trash'
                  ? 'bg-amber-50 text-amber-900 border border-amber-200 shadow-xs'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-strong)]'
              )}
            >
              <Archive size={13} />
              Trash & Restore Window ({filteredDeletedPatients.length})
            </button>
          </div>

          {patientSubView === 'trash' ? (
            filteredDeletedPatients.length === 0 ? (
              <div className="text-center py-12 text-xs text-[var(--text-muted)] space-y-1">
                <Archive size={28} className="mx-auto text-[var(--text-muted)] opacity-50 mb-2" />
                <p className="font-semibold text-[var(--text-strong)]">Trash is empty</p>
                <p>No patients have been deleted. Deleted records remain recoverable here for 30 days.</p>
              </div>
            ) : (
              <div className="flex flex-col gap-2.5">
                {filteredDeletedPatients.map((p) => {
                  const deletedDate = p.deleted_at ? new Date(p.deleted_at) : new Date();
                  const daysPassed = Math.floor((Date.now() - deletedDate.getTime()) / (1000 * 60 * 60 * 24));
                  const daysRemaining = Math.max(0, 30 - daysPassed);
                  return (
                    <div
                      key={p.id}
                      className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-red-50/40 rounded-[var(--r-tile)] p-3.5 sm:p-4 border border-red-200 shadow-2xs"
                    >
                      <div className="flex items-start sm:items-center gap-3 min-w-0">
                        <div className="h-10 w-10 rounded-full bg-red-100 flex items-center justify-center font-bold text-xs text-red-700 shrink-0 border border-red-300">
                          <Archive size={16} />
                        </div>

                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="text-sm font-semibold text-[var(--text-strong)] leading-tight">{p.name}</span>
                            <span className="text-xs text-[var(--text-muted)] tabular-nums">{p.age} years</span>
                            <span className="text-[10px] bg-red-100 text-red-800 px-2 py-0.5 rounded-full font-semibold">
                              In Trash · {daysRemaining} days left to restore
                            </span>
                          </div>
                          <div className="flex items-center gap-x-2 gap-y-0.5 mt-1 text-xs text-[var(--text-muted)] flex-wrap">
                            <span className="font-mono text-[var(--text-strong)] font-semibold">{p.uhid}</span>
                            <span>·</span>
                            <span>Phone: {formatPhoneDisplay(p.phone)}</span>
                            <span>·</span>
                            <span>Deleted: {deletedDate.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })}</span>
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center justify-end gap-2 shrink-0 pt-2 sm:pt-0 border-t sm:border-t-0 border-red-200/60">
                        <button
                          title="Restore Patient to Active Queue"
                          onClick={() => handleRestorePatient(p)}
                          className="h-10 sm:h-8 px-3 sm:px-2.5 flex items-center justify-center gap-1.5 text-xs rounded-[var(--r-control)] font-semibold bg-green-100 text-green-800 hover:bg-green-200 transition-all cursor-pointer min-h-[40px] sm:min-h-0"
                        >
                          <RotateCcw size={13} />
                          <span>Restore Patient</span>
                        </button>
                        <button
                          title="Permanently Erase Patient Record"
                          onClick={() => promptPermanentDeletePatient(p)}
                          className="h-10 sm:h-8 px-3 sm:px-2.5 flex items-center justify-center gap-1.5 text-xs rounded-[var(--r-control)] font-semibold bg-red-100 text-red-800 hover:bg-red-200 transition-all cursor-pointer min-h-[40px] sm:min-h-0"
                        >
                          <Trash2 size={13} />
                          <span>Permanent Delete</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )
          ) : filteredPatients.length === 0 ? (
            <div className="text-center py-12 text-xs text-[var(--text-muted)] space-y-2">
              <p>No registered patients found in database.</p>
              <Link href="/reception/register" className="inline-block text-[var(--green-700)] font-semibold hover:underline">
                + Register New Patient
              </Link>
            </div>
          ) : (
            <div className="flex flex-col gap-2.5">
              {filteredPatients.map((p) => (
                <div
                  key={p.id}
                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-[var(--bg-tile)] rounded-[var(--r-tile)] p-3.5 sm:p-4 border border-[var(--line-soft)] shadow-2xs"
                >
                  <div className="flex items-start sm:items-center gap-3 min-w-0">
                    <div className="h-10 w-10 rounded-full bg-[var(--sage-100)] flex items-center justify-center font-bold text-xs text-[var(--green-900)] shrink-0 border border-[var(--green-300)]">
                      {p.blood_group || '—'}
                    </div>

                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-sm font-semibold text-[var(--text-strong)] leading-tight">{p.name}</span>
                        <span className="text-xs text-[var(--text-muted)] tabular-nums">
                          {p.age} years{p.gender ? ` · ${p.gender}` : ''}
                        </span>
                        {p.has_bp && <StatusPill variant="warning" label="BP" />}
                        {p.has_sugar && <StatusPill variant="info" label="Diabetes" />}
                      </div>
                      <div className="flex items-center gap-x-2 gap-y-0.5 mt-1 text-xs text-[var(--text-muted)] flex-wrap">
                        <span className="font-mono text-[var(--text-strong)] font-semibold">{p.uhid}</span>
                        <span>·</span>
                        <span>Phone: {formatPhoneDisplay(p.phone)}</span>
                        {p.other_conditions && (
                          <>
                            <span>·</span>
                            <span className="italic">{p.other_conditions}</span>
                          </>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center justify-end gap-2 shrink-0 pt-2 sm:pt-0 border-t sm:border-t-0 border-[var(--line-soft)]/60">
                    <button
                      title="Edit Patient"
                      onClick={() => setEditingPatient({ ...p })}
                      className="h-10 w-10 sm:h-8 sm:w-8 flex items-center justify-center rounded-[var(--r-control)] bg-white border border-[var(--line-soft)] text-[var(--text-strong)] hover:bg-[var(--bg-card)] transition-colors min-h-[40px] min-w-[40px] sm:min-h-0 sm:min-w-0 cursor-pointer"
                    >
                      <Pencil size={14} />
                    </button>
                    <button
                      title="Move Patient to Trash (Soft Delete)"
                      onClick={() => setSoftDeleteTarget(p)}
                      className="h-10 w-10 sm:h-8 sm:w-8 flex items-center justify-center rounded-[var(--r-control)] bg-[var(--danger-bg)] text-[var(--danger)] hover:brightness-95 transition-colors min-h-[40px] min-w-[40px] sm:min-h-0 sm:min-w-0 cursor-pointer"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>
      )}

      {/* ────────────────── TAB 3: VISITS & QUEUE ────────────────── */}
      {tab === 'visits' && (
        <Card>
          <CardHeader
            title="All OPD Visits & Active Tokens"
            count={filteredVisits.length}
            action={
              <div className="flex items-center gap-2 flex-wrap">
                <SearchInput
                  value={search}
                  onChange={setSearch}
                  placeholder="Search patient or doctor..."
                  className="w-full sm:w-52"
                />
              </div>
            }
          />

          {/* Monthly Reporting & Cleanup Controls */}
          <div className="bg-[var(--bg-tile)] p-3 sm:p-4 rounded-[var(--r-tile)] border border-[var(--line-soft)] mb-4 flex flex-col md:flex-row md:items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="font-semibold text-[var(--text-strong)] flex items-center gap-1.5">
                <Calendar size={14} className="text-[var(--green-700)]" />
                Select Period / Month:
              </span>
              <select
                value={selectedMonth}
                onChange={(e) => setSelectedMonth(e.target.value)}
                className="h-9 rounded-[var(--r-control)] border border-[var(--line-soft)] px-3 text-xs bg-white font-medium text-[var(--text-strong)] focus:outline-none focus:ring-1 focus:ring-[var(--green-700)] cursor-pointer"
              >
                <option value="all">All Time (Complete Database History · {visits.length} records)</option>
                {availableMonths.map((ym) => (
                  <option key={ym} value={ym}>
                    {formatMonthName(ym)} ({visits.filter((v) => getYearMonth(v.created_at) === ym).length} visits)
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              <Button
                size="sm"
                variant="secondary"
                icon={<Printer size={13} />}
                onClick={() => setShowMonthlyReportModal(true)}
              >
                Generate Monthly Report
              </Button>
              <Button
                size="sm"
                variant="danger"
                icon={<Trash2 size={13} />}
                onClick={() => {
                  setDeleteConfirmText('');
                  setShowMonthlyDeleteModal(true);
                }}
              >
                Clean-up Monthly Data
              </Button>
            </div>
          </div>

          {/* Month Summary KPI Stats */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 mb-4">
            <div className="bg-white p-2.5 rounded-[var(--r-control)] border border-[var(--line-soft)] shadow-2xs">
              <span className="text-[11px] text-[var(--text-muted)] block">Period Total Visits</span>
              <span className="text-lg font-bold text-[var(--text-strong)] tabular-nums">{monthStats.total}</span>
            </div>
            <div className="bg-white p-2.5 rounded-[var(--r-control)] border border-[var(--line-soft)] shadow-2xs">
              <span className="text-[11px] text-[var(--text-muted)] block">Completed Consultations</span>
              <span className="text-lg font-bold text-[var(--green-700)] tabular-nums">{monthStats.dispensed}</span>
            </div>
            <div className="bg-white p-2.5 rounded-[var(--r-control)] border border-[var(--line-soft)] shadow-2xs">
              <span className="text-[11px] text-[var(--text-muted)] block">Prescriptions Issued</span>
              <span className="text-lg font-bold text-[#8A6520] tabular-nums">{monthStats.prescribed}</span>
            </div>
            <div className="bg-white p-2.5 rounded-[var(--r-control)] border border-[var(--line-soft)] shadow-2xs">
              <span className="text-[11px] text-[var(--text-muted)] block">Waiting / In Cabin</span>
              <span className="text-lg font-bold text-[var(--info)] tabular-nums">{monthStats.waiting + monthStats.consulting}</span>
            </div>
          </div>

          {filteredVisits.length === 0 ? (
            <div className="text-center py-12 text-xs text-[var(--text-muted)] space-y-2">
              <p>No patient visits found for this selection.</p>
              <Link href="/reception/register" className="inline-block text-[var(--green-700)] font-semibold hover:underline">
                + Register Patient Visit
              </Link>
            </div>
          ) : (
            <div className="flex flex-col gap-2.5">
              {filteredVisits.map((v) => {
                const pat = patients.find((p) => p.id === v.patient_id);
                const doc = doctors.find((d) => d.id === v.doctor_id);
                return (
                  <div
                    key={v.id}
                    className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-[var(--bg-tile)] rounded-[var(--r-tile)] p-3.5 sm:p-4 border border-[var(--line-soft)] shadow-2xs"
                  >
                    <div className="flex items-start sm:items-center gap-3 min-w-0">
                      <div className="shrink-0 w-12 text-center bg-white rounded-[var(--r-control)] py-1.5 px-1 border border-[var(--line-soft)] shadow-2xs">
                        <p className="text-[18px] leading-none font-bold text-[var(--green-900)] tabular-nums">
                          #{String(v.token_number).padStart(2, '0')}
                        </p>
                        <p className="text-[9px] text-[var(--text-faint)] mt-1 font-bold">TOKEN</p>
                      </div>

                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-sm font-semibold text-[var(--text-strong)] leading-tight">
                            {pat?.name || 'Patient'}
                          </span>
                          <span className="text-xs text-[var(--text-muted)] font-mono">{v.visit_number}</span>
                          <StatusPill
                            variant={v.status === 'dispensed' ? 'success' : v.status === 'prescribed' ? 'warning' : 'info'}
                            label={v.status}
                          />
                        </div>
                        <div className="flex items-center gap-x-2 gap-y-0.5 mt-1 text-xs text-[var(--text-muted)] flex-wrap">
                          <span>
                            Doctor: <strong className="text-[var(--green-700)]">{doc?.full_name || 'Doctor'}</strong> ({doc?.specialization})
                          </span>
                          <span>·</span>
                          <span className="tabular-nums">Date: {new Date(v.created_at).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })} · {new Date(v.created_at).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}</span>
                          {v.follow_up_date && <span>· Follow-up: {v.follow_up_date}</span>}
                        </div>
                      </div>
                    </div>

                    <div className="flex justify-end pt-2 sm:pt-0 border-t sm:border-t-0 border-[var(--line-soft)]/60">
                      <button
                        title="Delete Visit"
                        onClick={() => promptDeleteVisit(v)}
                        className="h-10 w-10 sm:h-8 sm:w-8 flex items-center justify-center rounded-[var(--r-control)] bg-[var(--danger-bg)] text-[var(--danger)] hover:brightness-95 transition-colors shrink-0 min-h-[40px] min-w-[40px] sm:min-h-0 sm:min-w-0 cursor-pointer"
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </Card>
      )}

      {/* ────────────────── TAB 4: PRESCRIPTIONS ────────────────── */}
      {tab === 'prescriptions' && (
        <Card>
          <CardHeader title="All Prescriptions Generated" count={prescriptions.length} />

          {prescriptions.length === 0 ? (
            <div className="text-center py-12 text-xs text-[var(--text-muted)]">
              No prescriptions issued in the system yet.
            </div>
          ) : (
            <div className="flex flex-col gap-3">
              {prescriptions.map((rx) => {
                const pat = patients.find((p) => p.id === rx.patient_id);
                const doc = doctors.find((d) => d.id === rx.doctor_id);
                return (
                  <div
                    key={rx.id}
                    className="bg-[var(--bg-tile)] rounded-[var(--r-tile)] p-4 border border-[var(--line-soft)]"
                  >
                    <div className="flex items-start justify-between gap-3 mb-2">
                      <div>
                        <p className="text-sm font-semibold text-[var(--text-strong)]">
                          Patient: {pat?.name} (UHID: {pat?.uhid})
                        </p>
                        <p className="text-xs text-[var(--green-700)] font-medium">
                          Consultant: {doc?.full_name} ({doc?.specialization})
                        </p>
                      </div>
                      <button
                        title="Delete Prescription"
                        onClick={() => promptDeleteRx(rx.id)}
                        className="h-7 w-7 flex items-center justify-center rounded-full bg-[var(--danger-bg)] text-[var(--danger)] hover:brightness-95 transition-colors cursor-pointer"
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>

                    {rx.items && rx.items.length > 0 && (
                      <div className="bg-white rounded-[var(--r-control)] p-2.5 text-xs border border-[var(--line-soft)] mb-2">
                        <p className="font-semibold text-[var(--text-muted)] mb-1">Prescribed Medicines:</p>
                        <ul className="list-disc list-inside space-y-0.5">
                          {rx.items.map((i) => {
                            const formatted = formatStructuredMedicationRow(convertDbItemToStructured(i));
                            return (
                              <li key={i.id}>
                                <strong>{formatted.medicineAndStrength}</strong> — {formatted.prescribedDose} · {formatted.frequencyAndTiming} · {formatted.routeAndInstructions} · {formatted.duration}
                              </li>
                            );
                          })}
                        </ul>
                      </div>
                    )}

                    {rx.notes && (
                      <p className="text-xs text-[var(--text-muted)] italic">
                        Advice: &quot;{rx.notes}&quot;
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </Card>
      )}

      {/* ────────────────── TAB 5: AUDIT TRAIL & ACTIVITY LOG ────────────────── */}
      {tab === 'audit' && (
        <Card>
          <CardHeader
            title="Hospital System Audit Trail & Security Log"
            count={filteredAuditLogs.length}
            action={
              <div className="flex items-center gap-2 flex-wrap">
                <SearchInput
                  value={search}
                  onChange={setSearch}
                  placeholder="Search user, action, record..."
                  className="w-full sm:w-56"
                />
                <Button
                  size="sm"
                  variant="secondary"
                  icon={<RefreshCw size={13} />}
                  onClick={() => refetchAuditLogs()}
                >
                  Refresh
                </Button>
              </div>
            }
          />

          {/* Audit Category Filter Pills */}
          <div className="flex gap-1.5 p-1 bg-[var(--bg-canvas)] rounded-[var(--r-control)] border border-[var(--line-soft)] mb-4 overflow-x-auto no-scrollbar">
            {[
              { id: 'all', label: 'All Activities' },
              { id: 'auth', label: 'User Logins' },
              { id: 'staff', label: 'Staff Accounts' },
              { id: 'patient', label: 'Patient Registry' },
              { id: 'prescription', label: 'Prescriptions' },
              { id: 'system', label: 'System & Deletions' },
            ].map((cat) => (
              <button
                key={cat.id}
                onClick={() => setAuditCategory(cat.id as any)}
                className={clsx(
                  'px-3 py-1.5 rounded-[var(--r-control)] text-xs font-semibold whitespace-nowrap transition-all cursor-pointer',
                  auditCategory === cat.id
                    ? 'bg-white text-[var(--text-strong)] shadow-xs border border-[var(--line-soft)]'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-strong)]'
                )}
              >
                {cat.label}
              </button>
            ))}
          </div>

          {filteredAuditLogs.length === 0 ? (
            <div className="text-center py-12 text-xs text-[var(--text-muted)] space-y-1">
              <ShieldCheck size={32} className="mx-auto text-[var(--text-muted)] opacity-50 mb-2" />
              <p className="font-semibold text-[var(--text-strong)]">No activity logs found</p>
              <p>Hospital staff actions, logins, registrations, and deletions are recorded here automatically.</p>
            </div>
          ) : (
            <div className="overflow-x-auto border border-[var(--line-soft)] rounded-[var(--r-tile)]">
              <table className="w-full text-left text-xs">
                <thead className="bg-[var(--bg-tile)] border-b border-[var(--line-soft)] text-[var(--text-muted)] font-semibold uppercase tracking-wider text-[11px]">
                  <tr>
                    <th className="py-2.5 px-3.5">Timestamp</th>
                    <th className="py-2.5 px-3.5">Actor / User</th>
                    <th className="py-2.5 px-3.5">Action</th>
                    <th className="py-2.5 px-3.5">Entity / Scope</th>
                    <th className="py-2.5 px-3.5">Details & Metadata</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--line-soft)]">
                  {filteredAuditLogs.map((log) => {
                    const dt = new Date(log.created_at);
                    const formattedDate = dt.toLocaleDateString('en-IN', {
                      day: '2-digit',
                      month: 'short',
                      year: 'numeric',
                    });
                    const formattedTime = dt.toLocaleTimeString('en-IN', {
                      hour: '2-digit',
                      minute: '2-digit',
                      second: '2-digit',
                    });

                    // Action badge color
                    let badgeClass = 'bg-slate-100 text-slate-800 border-slate-300';
                    if (['USER_LOGIN', 'USER_REGISTERED', 'PATIENT_REGISTERED', 'PATIENT_RESTORED'].includes(log.action)) {
                      badgeClass = 'bg-emerald-50 text-emerald-800 border-emerald-300';
                    } else if (['PRESCRIPTION_ISSUED'].includes(log.action)) {
                      badgeClass = 'bg-sky-50 text-sky-800 border-sky-300';
                    } else if (['STAFF_UPDATED', 'PATIENT_UPDATED', 'PATIENT_SOFT_DELETED'].includes(log.action)) {
                      badgeClass = 'bg-amber-50 text-amber-800 border-amber-300';
                    } else if (
                      [
                        'DATABASE_PURGED',
                        'STAFF_DELETED',
                        'PATIENT_PERMANENTLY_DELETED',
                        'VISIT_DELETED',
                        'PRESCRIPTION_DELETED',
                        'DRUG_DELETED',
                      ].includes(log.action)
                    ) {
                      badgeClass = 'bg-rose-50 text-rose-800 border-rose-300';
                    }

                    return (
                      <tr key={log.id} className="hover:bg-[var(--bg-tile)]/50 transition-colors">
                        <td className="py-2.5 px-3.5 whitespace-nowrap text-[var(--text-muted)] font-mono text-[11px]">
                          <div>{formattedDate}</div>
                          <div className="text-[10px] text-[var(--text-muted)] opacity-75">{formattedTime}</div>
                        </td>
                        <td className="py-2.5 px-3.5 whitespace-nowrap">
                          <div className="font-semibold text-[var(--text-strong)]">{log.user_name || 'System / Service'}</div>
                          {log.user_role && (
                            <span className="text-[10px] font-medium text-[var(--text-muted)] capitalize">
                              {log.user_role}
                            </span>
                          )}
                        </td>
                        <td className="py-2.5 px-3.5 whitespace-nowrap">
                          <span className={clsx('inline-block px-2 py-0.5 rounded-full text-[10px] font-semibold border', badgeClass)}>
                            {log.action}
                          </span>
                        </td>
                        <td className="py-2.5 px-3.5 whitespace-nowrap">
                          <span className="capitalize font-mono text-[11px] text-[var(--text-strong)]">
                            {log.entity_type || '—'}
                          </span>
                          {log.entity_id && (
                            <span className="block text-[10px] text-[var(--text-muted)] font-mono">
                              {log.entity_id.length > 12 ? log.entity_id.slice(0, 8) + '...' : log.entity_id}
                            </span>
                          )}
                        </td>
                        <td className="py-2.5 px-3.5 text-[var(--text-body)]">
                          <p className="leading-snug">{log.details || '—'}</p>
                          {log.new_data && (
                            <details className="mt-1 text-[11px] text-[var(--text-muted)] cursor-pointer">
                              <summary className="hover:text-[var(--text-strong)]">View Payload</summary>
                              <pre className="mt-1 p-2 bg-[var(--bg-canvas)] rounded border text-[10px] font-mono overflow-x-auto max-w-md">
                                {JSON.stringify(log.new_data, null, 2)}
                              </pre>
                            </details>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      )}
      </div>

      {/* ────────────────── DIALOG: EDIT USER LOGIN ────────────────── */}
      <Dialog
        open={Boolean(editingUser)}
        onClose={() => {
          setEditingUser(null);
          setUserEditErrors({});
        }}
        title="Edit Staff Login & Account"
        maxWidth="lg"
      >
        {editingUser && (
          <form onSubmit={handleSaveUserEdit} noValidate className="flex flex-col gap-3.5 text-xs">
            <div>
              <label htmlFor="admin-user-name" className="text-[var(--text-muted)] block mb-1">
                Full Name *
              </label>
              <input
                id="admin-user-name"
                type="text"
                value={editingUser.full_name}
                onChange={(e) => setEditingUser({ ...editingUser, full_name: e.target.value })}
                className="h-11 w-full rounded-[var(--r-control)] border border-[var(--line-soft)] px-3 text-base sm:text-xs"
                required
              />
            </div>

            <div>
              <label htmlFor="admin-user-email" className="text-[var(--text-muted)] block mb-1">
                Email (Login ID) *
              </label>
              <input
                ref={userEmailInputRef}
                id="admin-user-email"
                type="email"
                value={editingUser.email}
                aria-invalid={Boolean(userEditErrors.email)}
                aria-describedby={userEditErrors.email ? 'admin-user-email-err' : undefined}
                onChange={(e) => {
                  setEditingUser({ ...editingUser, email: e.target.value });
                  setUserEditErrors((p) => ({ ...p, email: undefined }));
                }}
                className={clsx(
                  'h-11 w-full rounded-[var(--r-control)] border px-3 text-base sm:text-xs',
                  userEditErrors.email ? 'border-[var(--danger)]' : 'border-[var(--line-soft)]'
                )}
                required
              />
              {userEditErrors.email && (
                <p id="admin-user-email-err" role="alert" className="text-[11px] font-medium text-[var(--danger)] mt-1">
                  {userEditErrors.email}
                </p>
              )}
            </div>

            <div>
              <label htmlFor="admin-user-password" className="text-[var(--text-muted)] block mb-1">
                Password
              </label>
              <input
                id="admin-user-password"
                type="text"
                value={editingUser.password || ''}
                onChange={(e) => setEditingUser({ ...editingUser, password: e.target.value })}
                className="h-11 w-full rounded-[var(--r-control)] border border-[var(--line-soft)] px-3 text-base sm:text-xs"
                placeholder="Set login password"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="admin-user-role" className="text-[var(--text-muted)] block mb-1">
                  Role
                </label>
                <select
                  id="admin-user-role"
                  value={editingUser.role}
                  disabled={editingUser.role === 'doctor'}
                  onChange={(e) => setEditingUser({ ...editingUser, role: e.target.value as UserRole })}
                  className="h-11 w-full rounded-[var(--r-control)] border border-[var(--line-soft)] px-3 text-base sm:text-xs capitalize disabled:bg-gray-50 disabled:text-[var(--text-muted)]"
                >
                  <option value="admin">Super Admin</option>
                  {editingUser.role === 'doctor' && <option value="doctor">Doctor (Single Consultant)</option>}
                  <option value="receptionist">Receptionist</option>
                </select>
              </div>
              <div>
                <label htmlFor="admin-user-phone" className="text-[var(--text-muted)] block mb-1">
                  Phone
                </label>
                <input
                  ref={userPhoneInputRef}
                  id="admin-user-phone"
                  type="tel"
                  inputMode="numeric"
                  value={editingUser.phone || ''}
                  aria-invalid={Boolean(userEditErrors.phone)}
                  aria-describedby={userEditErrors.phone ? 'admin-user-phone-err' : undefined}
                  onChange={(e) => {
                    setEditingUser({ ...editingUser, phone: e.target.value.replace(/\D/g, '').slice(0, 10) });
                    setUserEditErrors((p) => ({ ...p, phone: undefined }));
                  }}
                  maxLength={10}
                  placeholder="10-digit mobile number"
                  className={clsx(
                    'h-11 w-full rounded-[var(--r-control)] border px-3 text-base sm:text-xs',
                    userEditErrors.phone ? 'border-[var(--danger)]' : 'border-[var(--line-soft)]'
                  )}
                />
                {userEditErrors.phone && (
                  <p id="admin-user-phone-err" role="alert" className="text-[11px] font-medium text-[var(--danger)] mt-1">
                    {userEditErrors.phone}
                  </p>
                )}
              </div>
            </div>

            {editingUser.role === 'doctor' && (
              <div className="bg-[var(--bg-tile)] p-3 rounded-[var(--r-tile)] space-y-2 border">
                <p className="font-semibold text-[var(--green-700)]">Doctor Differentiation</p>
                <div>
                  <label htmlFor="admin-doc-spec" className="text-[var(--text-muted)] block mb-1">
                    Specialization
                  </label>
                  <input
                    id="admin-doc-spec"
                    type="text"
                    value={editingUser.specialization || ''}
                    onChange={(e) => setEditingUser({ ...editingUser, specialization: e.target.value })}
                    className="h-10 w-full rounded-[var(--r-control)] border px-2 text-base sm:text-xs bg-white"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label htmlFor="admin-doc-room" className="text-[var(--text-muted)] block mb-1">
                      Room / Cabin
                    </label>
                    <input
                      id="admin-doc-room"
                      type="text"
                      value={editingUser.consultation_room || ''}
                      onChange={(e) => setEditingUser({ ...editingUser, consultation_room: e.target.value })}
                      className="h-10 w-full rounded-[var(--r-control)] border px-2 text-base sm:text-xs bg-white"
                    />
                  </div>
                  <div>
                    <label htmlFor="admin-doc-fee" className="text-[var(--text-muted)] block mb-1">
                      Fee (₹)
                    </label>
                    <input
                      id="admin-doc-fee"
                      type="number"
                      inputMode="numeric"
                      value={editingUser.consultation_fee || 500}
                      onChange={(e) => setEditingUser({ ...editingUser, consultation_fee: Number(e.target.value) })}
                      className="h-10 w-full rounded-[var(--r-control)] border px-2 text-base sm:text-xs bg-white"
                    />
                  </div>
                </div>
              </div>
            )}

            <div className="flex gap-2 pt-3 border-t mt-2">
              <Button type="button" variant="secondary" onClick={() => setEditingUser(null)} className="flex-1 min-h-[44px]">
                Cancel
              </Button>
              <Button type="submit" variant="primary" className="flex-1 min-h-[44px]">
                Save Changes
              </Button>
            </div>
          </form>
        )}
      </Dialog>

      {/* ────────────────── DIALOG: EDIT PATIENT ────────────────── */}
      <Dialog
        open={Boolean(editingPatient)}
        onClose={() => {
          setEditingPatient(null);
          setPatientEditErrors({});
        }}
        title="Edit Patient Record"
        maxWidth="md"
      >
        {editingPatient && (
          <form onSubmit={handleSavePatientEdit} noValidate className="flex flex-col gap-3 text-xs">
            <div>
              <label htmlFor="admin-patient-name" className="text-[var(--text-muted)] block mb-1">
                Full Name *
              </label>
              <input
                ref={patientNameInputRef}
                id="admin-patient-name"
                type="text"
                value={editingPatient.name}
                aria-invalid={Boolean(patientEditErrors.name)}
                aria-describedby={patientEditErrors.name ? 'admin-patient-name-err' : undefined}
                onChange={(e) => {
                  setEditingPatient({ ...editingPatient, name: e.target.value });
                  setPatientEditErrors((p) => ({ ...p, name: undefined }));
                }}
                className={clsx(
                  'h-11 w-full rounded-[var(--r-control)] border px-3 text-base sm:text-xs',
                  patientEditErrors.name ? 'border-[var(--danger)]' : 'border-[var(--line-soft)]'
                )}
                required
              />
              {patientEditErrors.name && (
                <p id="admin-patient-name-err" role="alert" className="text-[11px] font-medium text-[var(--danger)] mt-1">
                  {patientEditErrors.name}
                </p>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label htmlFor="admin-patient-age" className="text-[var(--text-muted)] block mb-1">
                  Age
                </label>
                <input
                  id="admin-patient-age"
                  type="number"
                  inputMode="numeric"
                  value={editingPatient.age}
                  onChange={(e) => setEditingPatient({ ...editingPatient, age: Number(e.target.value) })}
                  className="h-11 w-full rounded-[var(--r-control)] border border-[var(--line-soft)] px-3 text-base sm:text-xs"
                  required
                />
              </div>
              <div>
                <label htmlFor="admin-patient-gender" className="text-[var(--text-muted)] block mb-1">
                  Sex / Gender
                </label>
                <select
                  id="admin-patient-gender"
                  value={editingPatient.gender || ''}
                  onChange={(e) =>
                    setEditingPatient({
                      ...editingPatient,
                      gender: normalizePatientGender(e.target.value),
                    })
                  }
                  className="h-11 w-full rounded-[var(--r-control)] border border-[var(--line-soft)] px-3 text-base sm:text-xs bg-white"
                >
                  <option value="">Not specified</option>
                  {PATIENT_GENDERS.map((g) => (
                    <option key={g} value={g}>
                      {g}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="admin-patient-phone" className="text-[var(--text-muted)] block mb-1">
                  Phone *
                </label>
                <input
                  ref={patientPhoneInputRef}
                  id="admin-patient-phone"
                  type="tel"
                  inputMode="numeric"
                  value={editingPatient.phone}
                  aria-invalid={Boolean(patientEditErrors.phone)}
                  aria-describedby={patientEditErrors.phone ? 'admin-patient-phone-err' : undefined}
                  onChange={(e) => {
                    setEditingPatient({ ...editingPatient, phone: e.target.value.replace(/\D/g, '').slice(0, 10) });
                    setPatientEditErrors((p) => ({ ...p, phone: undefined }));
                  }}
                  maxLength={10}
                  placeholder="10-digit mobile number"
                  className={clsx(
                    'h-11 w-full rounded-[var(--r-control)] border px-3 text-base sm:text-xs',
                    patientEditErrors.phone ? 'border-[var(--danger)]' : 'border-[var(--line-soft)]'
                  )}
                  required
                />
                {patientEditErrors.phone && (
                  <p id="admin-patient-phone-err" role="alert" className="text-[11px] font-medium text-[var(--danger)] mt-1">
                    {patientEditErrors.phone}
                  </p>
                )}
              </div>
            </div>

            <div>
              <label htmlFor="admin-patient-notes" className="text-[var(--text-muted)] block mb-1">
                Conditions / Notes
              </label>
              <input
                id="admin-patient-notes"
                type="text"
                value={editingPatient.other_conditions || ''}
                onChange={(e) => setEditingPatient({ ...editingPatient, other_conditions: e.target.value })}
                className="h-11 w-full rounded-[var(--r-control)] border border-[var(--line-soft)] px-3 text-base sm:text-xs"
              />
            </div>

            <div className="flex gap-2 pt-3 border-t mt-2">
              <Button type="button" variant="secondary" onClick={() => setEditingPatient(null)} className="flex-1 min-h-[44px]">
                Cancel
              </Button>
              <Button type="submit" variant="primary" className="flex-1 min-h-[44px]">
                Save Patient
              </Button>
            </div>
          </form>
        )}
      </Dialog>

      {/* ────────────────── DIALOG: SOFT DELETE PATIENT (Initial focus on safe Cancel) ────────────────── */}
      <Dialog
        open={Boolean(softDeleteTarget)}
        onClose={() => setSoftDeleteTarget(null)}
        initialFocusRef={softDeleteCancelRef}
        title="Move Patient to Trash?"
        maxWidth="sm"
        headerSlot={
          <div className="h-9 w-9 rounded-full bg-amber-100 text-amber-700 flex items-center justify-center shrink-0">
            <Archive size={18} />
          </div>
        }
      >
        {softDeleteTarget && (
          <div className="space-y-4">
            <p className="text-xs text-[var(--text-muted)] leading-relaxed">
              Move <strong>{softDeleteTarget.name}</strong> ({softDeleteTarget.uhid}) to Trash? The patient will be hidden from OPD queues
              but safely kept in the <strong>30-day restore window</strong>.
            </p>
            <div className="flex gap-2 pt-2 border-t border-[var(--line-soft)]">
              <Button ref={softDeleteCancelRef} variant="secondary" className="flex-1" onClick={() => setSoftDeleteTarget(null)}>
                Cancel
              </Button>
              <Button variant="danger" className="flex-1 font-semibold" onClick={handleConfirmSoftDelete}>
                Move to Trash
              </Button>
            </div>
          </div>
        )}
      </Dialog>

      {/* ────────────────── DIALOG: HIGH-SECURITY DESTRUCTIVE ACTION (Initial focus on safe Cancel) ────────────────── */}
      <Dialog
        open={Boolean(destructiveAction)}
        onClose={() => {
          if (!isExecutingDestructive) {
            setDestructiveAction(null);
            setTypedConfirmWord('');
            setAdminPassword('');
            setDestructiveError('');
          }
        }}
        preventClose={isExecutingDestructive}
        initialFocusRef={destructiveCancelRef}
        title={destructiveAction?.title || 'Confirm Destructive Action'}
        description="Critical Destructive Authorization"
        maxWidth="md"
        className="border-red-200"
        headerSlot={
          <div className="h-9 w-9 rounded-full bg-red-100 text-red-600 flex items-center justify-center shrink-0">
            <AlertTriangle size={18} />
          </div>
        }
      >
        {destructiveAction && (
          <div>
            <p className="text-xs text-[var(--text-body)] mb-4 bg-red-50 p-3 rounded-[var(--r-tile)] border border-red-200/70 leading-relaxed">
              {destructiveAction.description}
            </p>

            {destructiveError && (
              <div role="alert" className="mb-3 p-2.5 bg-red-100 text-red-800 rounded-[var(--r-control)] text-xs font-semibold flex items-center gap-1.5">
                <AlertTriangle size={14} className="shrink-0" />
                <span>{destructiveError}</span>
              </div>
            )}

            <div className="space-y-3.5 mb-5 text-xs">
              <div>
                <label htmlFor="destructive-confirm-word" className="block font-medium text-[var(--text-strong)] mb-1">
                  Type <span className="font-mono font-bold text-red-600">{destructiveAction.confirmWord}</span> in capital letters to confirm:
                </label>
                <input
                  id="destructive-confirm-word"
                  type="text"
                  value={typedConfirmWord}
                  onChange={(e) => {
                    setTypedConfirmWord(e.target.value);
                    setDestructiveError('');
                  }}
                  placeholder={`Type ${destructiveAction.confirmWord}`}
                  className="h-11 w-full rounded-[var(--r-control)] border border-[var(--line-soft)] px-3 font-mono text-base sm:text-sm uppercase bg-white focus:outline-none focus:border-red-500"
                />
              </div>

              <div>
                <label htmlFor="destructive-admin-pass" className="block font-medium text-[var(--text-strong)] mb-1 flex items-center gap-1">
                  <Lock size={12} />
                  Enter Super Admin Password:
                </label>
                <input
                  id="destructive-admin-pass"
                  type="password"
                  value={adminPassword}
                  onChange={(e) => {
                    setAdminPassword(e.target.value);
                    setDestructiveError('');
                  }}
                  placeholder="Super Admin login password"
                  className="h-11 w-full rounded-[var(--r-control)] border border-[var(--line-soft)] px-3 text-base sm:text-sm bg-white focus:outline-none focus:border-red-500"
                />
              </div>
            </div>

            <div className="flex gap-2 pt-2 border-t border-[var(--line-soft)]">
              <Button
                ref={destructiveCancelRef}
                variant="secondary"
                className="flex-1"
                disabled={isExecutingDestructive}
                onClick={() => {
                  setDestructiveAction(null);
                  setTypedConfirmWord('');
                  setAdminPassword('');
                  setDestructiveError('');
                }}
              >
                Cancel
              </Button>
              <Button
                variant="danger"
                className="flex-1 font-semibold"
                loading={isExecutingDestructive}
                disabled={isExecutingDestructive || !typedConfirmWord.trim() || !adminPassword.trim()}
                onClick={executeDestructiveAction}
              >
                {isExecutingDestructive ? 'Authorizing & Deleting...' : `Confirm & ${destructiveAction.confirmWord}`}
              </Button>
            </div>
          </div>
        )}
      </Dialog>

      {/* ────────────────── DIALOG: MONTHLY REPORT ────────────────── */}
      <Dialog
        open={showMonthlyReportModal}
        onClose={() => setShowMonthlyReportModal(false)}
        title="Monthly OPD & Patient Report"
        description={`${selectedMonth === 'all' ? 'All Time Database Summary' : formatMonthName(selectedMonth)} · ${settings.hospital_name}`}
        maxWidth="3xl"
        className="paper-a4"
        headerSlot={
          <div className="h-9 w-9 rounded-full bg-[var(--green-100)] text-[var(--green-800)] flex items-center justify-center shrink-0">
            <FileText size={18} />
          </div>
        }
      >
        <div>
          {/* Printable summary card */}
          <div className="bg-[var(--bg-tile)] p-4 rounded-[var(--r-tile)] border border-[var(--line-soft)] mb-4 text-xs space-y-2">
            <div className="flex justify-between items-center border-b pb-2">
              <span className="font-bold text-sm text-[var(--text-strong)]">{settings.hospital_name}</span>
              <span className="text-[var(--text-muted)]">Generated: {new Date().toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })}</span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1 text-[11px]">
              <div>
                <span className="text-[var(--text-muted)]">Total Consultations:</span>
                <p className="text-sm font-bold text-[var(--text-strong)]">{monthStats.total}</p>
              </div>
              <div>
                <span className="text-[var(--text-muted)]">Completed Consultations:</span>
                <p className="text-sm font-bold text-[var(--green-700)]">{monthStats.dispensed}</p>
              </div>
              <div>
                <span className="text-[var(--text-muted)]">Prescriptions Issued:</span>
                <p className="text-sm font-bold text-[#8A6520]">{monthStats.prescribed}</p>
              </div>
              <div>
                <span className="text-[var(--text-muted)]">Active in Queue:</span>
                <p className="text-sm font-bold text-[var(--info)]">{monthStats.waiting + monthStats.consulting}</p>
              </div>
            </div>
          </div>

          {/* Itemized Table */}
          <div className="border border-[var(--line-soft)] rounded-[var(--r-tile)] overflow-hidden mb-4 text-xs">
            <div className="max-h-80 overflow-y-auto print:max-h-none print:overflow-visible">
              <table className="w-full text-left">
                <thead className="bg-[var(--bg-tile)] sticky top-0 border-b border-[var(--line-soft)] text-[var(--text-muted)] text-[11px]">
                  <tr>
                    <th className="p-2.5">Token</th>
                    <th className="p-2.5">Patient Name</th>
                    <th className="p-2.5">UHID</th>
                    <th className="p-2.5">Consultant</th>
                    <th className="p-2.5">Status</th>
                    <th className="p-2.5 text-right">Date</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--line-soft)]">
                  {visitsForSelectedPeriod.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="p-4 text-center text-[var(--text-muted)]">
                        No patient records found for this period.
                      </td>
                    </tr>
                  ) : (
                    visitsForSelectedPeriod.map((v) => {
                      const pat = patients.find((p) => p.id === v.patient_id);
                      const doc = doctors.find((d) => d.id === v.doctor_id || d.user_id === v.doctor_id);
                      return (
                        <tr key={v.id} className="hover:bg-[var(--bg-card)] avoid-break">
                          <td className="p-2.5 font-bold tabular-nums">#{String(v.token_number).padStart(2, '0')}</td>
                          <td className="p-2.5 font-medium">{pat?.name || 'Patient'}</td>
                          <td className="p-2.5 font-mono text-[11px]">{pat?.uhid || '—'}</td>
                          <td className="p-2.5 text-[var(--green-800)]">{doc?.full_name || 'Doctor'}</td>
                          <td className="p-2.5">
                            <span className="text-[10px] font-semibold uppercase px-1.5 py-0.5 rounded bg-gray-100">
                              {v.status}
                            </span>
                          </td>
                          <td className="p-2.5 text-right text-[var(--text-muted)] tabular-nums">
                            {new Date(v.created_at).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' })}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>

          <div className="flex gap-2 no-print">
            <Button
              variant="secondary"
              icon={<Printer size={15} />}
              onClick={() => window.print()}
              className="flex-1"
              title="Print Report on A4 / Letter printer"
            >
              Print Report
            </Button>
            <Button variant="secondary" onClick={() => setShowMonthlyReportModal(false)} className="flex-1">
              Close
            </Button>
          </div>
        </div>
      </Dialog>

      {/* ────────────────── DIALOG: MONTHLY DATA CLEAN-UP (Initial focus on safe Cancel) ────────────────── */}
      <Dialog
        open={showMonthlyDeleteModal}
        onClose={() => {
          if (!isDeletingMonthlyData) {
            setShowMonthlyDeleteModal(false);
            setDeleteConfirmText('');
            setMonthlyDeleteError('');
          }
        }}
        preventClose={isDeletingMonthlyData}
        initialFocusRef={monthlyDeleteCancelRef}
        title="Monthly Data Clean-Up"
        description="Permanent database deletion of historical visits"
        maxWidth="md"
        headerSlot={
          <div className="h-9 w-9 rounded-full bg-red-100 text-red-600 flex items-center justify-center shrink-0">
            <AlertTriangle size={18} />
          </div>
        }
      >
        <div className="space-y-3 mb-4 text-xs">
          <p className="text-[var(--text-muted)]">
            Select deletion scope. Prescriptions associated with the selected visits will also be cleaned up.
          </p>

          <div className="space-y-2 border border-[var(--line-soft)] rounded-[var(--r-control)] p-3 bg-[var(--bg-tile)]">
            <label className="flex items-start gap-2.5 cursor-pointer">
              <input
                type="radio"
                name="deleteMode"
                checked={deleteMode === 'month'}
                onChange={() => {
                  setDeleteMode('month');
                  setMonthlyDeleteError('');
                }}
                className="mt-0.5 accent-[var(--green-900)]"
              />
              <div>
                <span className="font-semibold block text-[var(--text-strong)]">
                  Delete specific month: {selectedMonth === 'all' ? 'Select a month from dropdown first' : formatMonthName(selectedMonth)}
                </span>
                <span className="text-[var(--text-muted)] text-[11px]">
                  {selectedMonth === 'all'
                    ? 'Disabled: Select a specific month from the period dropdown on the page'
                    : `${visitsForSelectedPeriod.length} visits found for ${formatMonthName(selectedMonth)}`}
                </span>
              </div>
            </label>

            <label className="flex items-start gap-2.5 cursor-pointer pt-2 border-t border-[var(--line-soft)]">
              <input
                type="radio"
                name="deleteMode"
                checked={deleteMode === 'older30'}
                onChange={() => {
                  setDeleteMode('older30');
                  setMonthlyDeleteError('');
                }}
                className="mt-0.5 accent-[var(--green-900)]"
              />
              <div>
                <span className="font-semibold block text-[var(--text-strong)]">
                  Purge all records older than 30 days
                </span>
                <span className="text-[var(--text-muted)] text-[11px]">
                  {visitsOlderThan30Days.length} visits eligible for purge (&gt;30 days old)
                </span>
              </div>
            </label>
          </div>

          <div className="bg-red-50 p-2.5 rounded-[var(--r-control)] border border-red-200 text-red-800 text-[11px]">
            <strong className="block mb-0.5">Safety Confirmation:</strong>
            To prevent accidental deletion, type <strong>DELETE</strong> in the box below to authorize.
          </div>

          <input
            ref={monthlyConfirmInputRef}
            type="text"
            placeholder="Type DELETE to confirm"
            value={deleteConfirmText}
            aria-invalid={Boolean(monthlyDeleteError)}
            onChange={(e) => {
              setDeleteConfirmText(e.target.value);
              setMonthlyDeleteError('');
            }}
            className="h-11 w-full rounded-[var(--r-control)] border border-[var(--line-soft)] px-3 text-base sm:text-xs font-mono uppercase bg-white"
          />

          {monthlyDeleteError && (
            <p role="alert" className="text-[11px] font-medium text-[var(--danger)]">
              {monthlyDeleteError}
            </p>
          )}
        </div>

        <div className="flex gap-2 pt-2 border-t border-[var(--line-soft)]">
          <Button
            ref={monthlyDeleteCancelRef}
            variant="secondary"
            disabled={isDeletingMonthlyData}
            onClick={() => {
              setShowMonthlyDeleteModal(false);
              setDeleteConfirmText('');
              setMonthlyDeleteError('');
            }}
            className="flex-1"
          >
            Cancel
          </Button>
          <Button
            variant="danger"
            loading={isDeletingMonthlyData}
            disabled={
              deleteConfirmText.trim().toUpperCase() !== 'DELETE' ||
              isDeletingMonthlyData ||
              (deleteMode === 'month' && (selectedMonth === 'all' || visitsForSelectedPeriod.length === 0)) ||
              (deleteMode === 'older30' && visitsOlderThan30Days.length === 0)
            }
            onClick={handleExecuteMonthlyDelete}
            className="flex-1"
          >
            {isDeletingMonthlyData ? 'Deleting Data...' : 'Permanently Delete'}
          </Button>
        </div>
      </Dialog>
    </>
  );
}
