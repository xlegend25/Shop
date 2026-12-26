import type { ReactNode } from 'react';
import { Navigate } from 'react-router-dom';
import { useAuth } from './AuthProvider';
import { decideAccess } from '../lib/access';

export function Guard({ ownerOnly, children }: { ownerOnly?: boolean; children: ReactNode }) {
  const { db, session, profile, loading } = useAuth();
  if (loading) return <p>Loading…</p>;
  const access = decideAccess(!!session, profile, ownerOnly);
  if (access === 'login') return <Navigate to="/login" replace />;
  if (access === 'forbidden') return <p role="alert">Only the owner can open this page.</p>;
  if (access === 'inactive') return (
    <div role="alert">
      <p>This account is not active or could not be loaded. Ask the owner.</p>
      <button className="underline" onClick={() => db.auth.signOut()}>Log out</button>
    </div>
  );
  return <>{children}</>;
}
