import { createClient } from '@supabase/supabase-js';

const { VITE_SUPABASE_URL: url, VITE_SUPABASE_ANON_KEY: key } = process.env;
if (!url || !key) { console.error('Missing values in .env'); process.exit(1); }
const { data, error } = await createClient(url, key).rpc('health_check');
if (error || data !== 'ok') { console.error('FAIL', error?.message ?? data); process.exit(1); }
console.log('PASS database connected');
