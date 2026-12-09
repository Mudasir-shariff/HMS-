import { describe, it, expect } from 'vitest';
import { verifyFixedHospitalAccount } from '../src/lib/auth/server-accounts';
import { canAccess, ROLE_HOME, SINGLE_LOGIN_IDS } from '../src/lib/auth/roles';

describe('Single Login Doctor Portal Credentials', () => {
  it('authenticates doctor with exact Doctor@RK credentials', () => {
    const res = verifyFixedHospitalAccount('Doctor@RK', 'RK@1243');
    expect(res.matchedUsername).toBe(true);
    expect(res.valid).toBe(true);
    expect(res.account?.role).toBe('doctor');
    expect(res.account?.id).toBe(SINGLE_LOGIN_IDS.DOCTOR);
    expect(res.account?.doctorId).toBe(SINGLE_LOGIN_IDS.DOCTOR);
    expect(res.account?.username).toBe('Doctor@RK');
  });

  it('rejects removed receptionist RKHOSPITAL credentials', () => {
    const res = verifyFixedHospitalAccount('RKHOSPITAL', 'RK@26-1203');
    expect(res.matchedUsername).toBe(false);
    expect(res.valid).toBe(false);
    expect(res.account).toBeUndefined();
  });

  it('handles case-insensitive and whitespace-trimmed doctor username', () => {
    const doc = verifyFixedHospitalAccount('  doctor@rk  ', 'RK@1243');
    expect(doc.valid).toBe(true);
    expect(doc.account?.role).toBe('doctor');
  });

  it('enforces case-sensitive password verification and rejects invalid passwords', () => {
    const wrongCaseDoc = verifyFixedHospitalAccount('Doctor@RK', 'rk@1243');
    expect(wrongCaseDoc.matchedUsername).toBe(true);
    expect(wrongCaseDoc.valid).toBe(false);
    expect(wrongCaseDoc.account).toBeUndefined();

    const wrongPass = verifyFixedHospitalAccount('Doctor@RK', 'wrongpass');
    expect(wrongPass.matchedUsername).toBe(true);
    expect(wrongPass.valid).toBe(false);
  });

  it('does not match unknown usernames', () => {
    const unknown = verifyFixedHospitalAccount('random@hospital.com', 'RK@1243');
    expect(unknown.matchedUsername).toBe(false);
    expect(unknown.valid).toBe(false);
  });
});

describe('Doctor-Only Routing & Access Control', () => {
  it('routes doctor to /doctor and restricts removed portals', () => {
    expect(ROLE_HOME.doctor).toBe('/doctor');
    expect(canAccess('doctor', '/doctor')).toBe(true);
    expect(canAccess('doctor', '/doctor/prescribe')).toBe(true);
    expect(canAccess('doctor', '/reception')).toBe(false);
    expect(canAccess('doctor', '/admin')).toBe(false);
    expect(canAccess('doctor', '/ip')).toBe(false);
    expect(canAccess('doctor', '/analytics')).toBe(false);
  });
});
