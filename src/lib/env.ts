export type Env = { url: string; key: string };

function isSecretKey(key: string): boolean {
  if (key.startsWith('sb_secret_')) return true;
  const payload = key.split('.')[1];
  if (!payload) return false;
  try {
    const json = atob(payload.replace(/-/g, '+').replace(/_/g, '/'));
    return JSON.parse(json).role === 'service_role';
  } catch {
    return false;
  }
}

export function readEnv(source: Record<string, unknown>): Env {
  const url = String(source.VITE_SUPABASE_URL ?? '').trim();
  const key = String(source.VITE_SUPABASE_ANON_KEY ?? '').trim();
  if (!url || !key) throw new Error('Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in .env');
  if (!/^https:\/\/|^http:\/\/(localhost|127\.0\.0\.1)/.test(url)) throw new Error('Supabase URL must use https');
  if (isSecretKey(key)) throw new Error('Secret key must never be used in the browser');
  return { url, key };
}
