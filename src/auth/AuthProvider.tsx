import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import type { Session, SupabaseClient } from '@supabase/supabase-js';
import type { Profile } from '../lib/access';

type Auth = { db: SupabaseClient; session: Session | null; profile: Profile | null; loading: boolean };
const Ctx = createContext<Auth | null>(null);
export const useAuth = () => useContext(Ctx)!;

export function AuthProvider({ db, children }: { db: SupabaseClient; children: ReactNode }) {
  const [session, setSession] = useState<Session | null>();
  const [loaded, setLoaded] = useState<{ id: string; profile: Profile | null }>();
  const userId = session?.user.id;

  useEffect(() => {
    const { data } = db.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => data.subscription.unsubscribe();
  }, [db]);

  useEffect(() => {
    if (!userId) { setLoaded(undefined); return; }
    let live = true;
    db.from('profiles').select('role, active').eq('user_id', userId).maybeSingle()
      .then(({ data }) => { if (live) setLoaded({ id: userId, profile: data as Profile | null }); });
    return () => { live = false; };
  }, [db, userId]);

  const loading = session === undefined || (!!userId && loaded?.id !== userId);
  const profile = loaded && loaded.id === userId ? loaded.profile : null;
  return <Ctx.Provider value={{ db, session: session ?? null, profile, loading }}>{children}</Ctx.Provider>;
}
