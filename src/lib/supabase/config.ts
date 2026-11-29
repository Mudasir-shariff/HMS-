/**
 * Shared Supabase configuration helpers.
 * Prioritizes modern Publishable (`sb_publishable_...`) and Secret (`sb_secret_...`)
 * API keys while keeping legacy `anon` and `service_role` env variables as fallbacks.
 */

function cleanEnvValue(value?: string): string | undefined {
  const trimmed = value?.trim();
  return trimmed ? trimmed : undefined;
}

export function getSupabaseUrl(): string | undefined {
  const url = cleanEnvValue(process.env.NEXT_PUBLIC_SUPABASE_URL);
  if (!url || url === 'your-supabase-url' || url.includes('placeholder')) {
    return undefined;
  }
  return url;
}

export function getSupabasePublicKey(): string | undefined {
  const key =
    cleanEnvValue(process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY) ||
    cleanEnvValue(process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY);

  if (!key || key === 'your-publishable-key-here' || key === 'placeholder-key') {
    return undefined;
  }
  return key;
}

export function getSupabaseServerKey(): string | undefined {
  const secretKey =
    cleanEnvValue(process.env.SUPABASE_SECRET_KEY) ||
    cleanEnvValue(process.env.SUPABASE_SERVICE_ROLE_KEY);

  if (secretKey && secretKey !== 'your-secret-key-here') {
    return secretKey;
  }
  return getSupabasePublicKey();
}

export function isSupabaseConfigured(): boolean {
  return Boolean(getSupabaseUrl() && getSupabasePublicKey());
}
