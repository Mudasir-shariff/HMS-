import { describe, it, expect } from 'vitest';
import { verifyFixedHospitalAccount } from '../src/lib/auth/server-accounts';
import { canAccess, ROLE_HOME, SINGLE_LOGIN_IDS } from '../src/lib/auth/roles';

describe('Single Login Hospital Portal Credentials', () => {
  it('authenticates receptionist with exact RKHOSPITAL credentials', () => {
    const res = verifyFixedHospitalAccount('RKHOSPITAL', 'RK@26-1203');
    expect(res.matchedUsername).toBe(true);
    expect(res.valid).toBe(true);
    expect(res.account?.role).toBe('receptionist');
    expect(res.account?.id).toBe(SINGLE_LOGIN_IDS.RECEPTIONIST);
    expect(res.account?.username).toBe('RKHOSPITAL');
  });

  it('authenticates doctor with exact Doctor@RK credentials', () => {
    const res = verifyFixedHospitalAccount('Doctor@RK', 'RK@1243');
    expect(res.matchedUsername).toBe(true);
    expect(res.valid).toBe(true);
    expect(res.account?.role).toBe('doctor');
    expect(res.account?.id).toBe(SINGLE_LOGIN_IDS.DOCTOR);
    expect(res.account?.doctorId).toBe(SINGLE_LOGIN_IDS.DOCTOR);
    expect(res.account?.username).toBe('Doctor@RK');
  });

  it('handles case-insensitive and whitespace-trimmed usernames', () => {
    const rec = verifyFixedHospitalAccount('  rkhospital ', 'RK@26-1203');
    expect(rec.valid).toBe(true);
    expect(rec.account?.role).toBe('receptionist');

    const doc = verifyFixedHospitalAccount('doctor@rk', 'RK@1243');
    expect(doc.valid).toBe(true);
    expect(doc.account?.role).toBe('doctor');
  });

  it('enforces case-sensitive password verification and rejects invalid passwords', () => {
    const wrongCaseRec = verifyFixedHospitalAccount('RKHOSPITAL', 'rk@26-1203');
    expect(wrongCaseRec.matchedUsername).toBe(true);
    expect(wrongCaseRec.valid).toBe(false);
    expect(wrongCaseRec.account).toBeUndefined();

    const wrongCaseDoc = verifyFixedHospitalAccount('Doctor@RK', 'rk@1243');
    expect(wrongCaseDoc.matchedUsername).toBe(true);
    expect(wrongCaseDoc.valid).toBe(false);
    expect(wrongCaseDoc.account).toBeUndefined();

    const wrongPass = verifyFixedHospitalAccount('RKHOSPITAL', 'wrongpass');
    expect(wrongPass.matchedUsername).toBe(true);
    expect(wrongPass.valid).toBe(false);
  });

  it('does not match unknown usernames', () => {
    const unknown = verifyFixedHospitalAccount('random@hospital.com', 'RK@1243');
    expect(unknown.matchedUsername).toBe(false);
    expect(unknown.valid).toBe(false);
  });
});

describe('Role Routing & Access Control', () => {
  it('routes receptionist to /reception and restricts /doctor and /admin', () => {
    expect(ROLE_HOME.receptionist).toBe('/reception');
    expect(canAccess('receptionist', '/reception')).toBe(true);
    expect(canAccess('receptionist', '/reception/register')).toBe(true);
    expect(canAccess('receptionist', '/ip')).toBe(true);
    expect(canAccess('receptionist', '/doctor')).toBe(false);
    expect(canAccess('receptionist', '/admin')).toBe(false);
  });

  it('routes doctor to /doctor and restricts /reception and /admin', () => {
    expect(ROLE_HOME.doctor).toBe('/doctor');
    expect(canAccess('doctor', '/doctor')).toBe(true);
    expect(canAccess('doctor', '/doctor/prescribe')).toBe(true);
    expect(canAccess('doctor', '/reception')).toBe(false);
    expect(canAccess('doctor', '/admin')).toBe(false);
  });
});
