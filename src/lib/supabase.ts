import { createClient } from '@supabase/supabase-js';
import type { Env } from './env';

export const makeClient = ({ url, key }: Env) => createClient(url, key);
