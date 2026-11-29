import { describe, it, expect, afterEach } from 'vitest';
import {
  getSupabaseUrl,
  getSupabasePublicKey,
  getSupabaseServerKey,
  isSupabaseConfigured,
} from '../src/lib/supabase/config';

const ORIGINAL_ENV = { ...process.env };

describe('Supabase Publishable & Secret API Key Configuration', () => {
  afterEach(() => {
    process.env = { ...ORIGINAL_ENV };
  });

  it('accepts modern NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY without legacy anon key', () => {
    delete process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://example.supabase.co';
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_demo123';

    expect(getSupabaseUrl()).toBe('https://example.supabase.co');
    expect(getSupabasePublicKey()).toBe('sb_publishable_demo123');
    expect(isSupabaseConfigured()).toBe(true);
  });

  it('prefers publishable and secret keys over legacy anon and service_role keys', () => {
    process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://example.supabase.co';
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_new';
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = 'eyJ_legacy_anon';
    process.env.SUPABASE_SECRET_KEY = 'sb_secret_new';
    process.env.SUPABASE_SERVICE_ROLE_KEY = 'eyJ_legacy_service_role';

    expect(getSupabasePublicKey()).toBe('sb_publishable_new');
    expect(getSupabaseServerKey()).toBe('sb_secret_new');
  });

  it('falls back cleanly to legacy anon and service_role keys during migration', () => {
    delete process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
    delete process.env.SUPABASE_SECRET_KEY;
    process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://example.supabase.co';
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = 'eyJ_legacy_anon';
    process.env.SUPABASE_SERVICE_ROLE_KEY = 'eyJ_legacy_service_role';

    expect(getSupabasePublicKey()).toBe('eyJ_legacy_anon');
    expect(getSupabaseServerKey()).toBe('eyJ_legacy_service_role');
    expect(isSupabaseConfigured()).toBe(true);
  });

  it('falls back server key to publishable key when no secret key is configured', () => {
    delete process.env.SUPABASE_SECRET_KEY;
    delete process.env.SUPABASE_SERVICE_ROLE_KEY;
    delete process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://example.supabase.co';
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_only';

    expect(getSupabaseServerKey()).toBe('sb_publishable_only');
  });

  it('rejects placeholder or missing values', () => {
    delete process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
    delete process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://placeholder.supabase.co';

    expect(getSupabaseUrl()).toBeUndefined();
    expect(getSupabasePublicKey()).toBeUndefined();
    expect(isSupabaseConfigured()).toBe(false);
  });
});
