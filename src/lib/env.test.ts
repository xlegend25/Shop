import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readEnv } from './env.ts';

const ok = { VITE_SUPABASE_URL: 'https://x.supabase.co', VITE_SUPABASE_ANON_KEY: 'sb_publishable_abc' };
const jwt = (role: string) => `h.${Buffer.from(JSON.stringify({ role })).toString('base64url')}.s`;

test('accepts valid public settings', () => assert.equal(readEnv(ok).url, ok.VITE_SUPABASE_URL));
test('accepts anon JWT', () => assert.ok(readEnv({ ...ok, VITE_SUPABASE_ANON_KEY: jwt('anon') })));
test('rejects missing values', () => assert.throws(() => readEnv({}), /Set VITE/));
test('rejects plain http', () => assert.throws(() => readEnv({ ...ok, VITE_SUPABASE_URL: 'http://x.com' }), /https/));
test('rejects secret key', () => assert.throws(() => readEnv({ ...ok, VITE_SUPABASE_ANON_KEY: 'sb_secret_1' }), /Secret/));
test('rejects service_role JWT', () => assert.throws(() => readEnv({ ...ok, VITE_SUPABASE_ANON_KEY: jwt('service_role') }), /Secret/));
