import { useState, type FormEvent } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { useAuth } from './AuthProvider';
import { passwordError } from '../lib/access';

const field = 'block w-full rounded border p-3';
const button = 'w-full rounded bg-black p-3 text-white disabled:opacity-50';

function useSubmit(run: (data: FormData) => Promise<string>) {
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const onSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    setBusy(true); setMessage('');
    try { setMessage(await run(data)); }
    catch { setMessage('Network error. Try again.'); }
    finally { setBusy(false); }
  };
  return { message, busy, onSubmit };
}

export function Login() {
  const { db, session } = useAuth();
  const f = useSubmit(async (d) => {
    const { error } = await db.auth.signInWithPassword({ email: String(d.get('email')), password: String(d.get('password')) });
    return error ? 'Wrong email or password, or login failed.' : '';
  });
  if (session) return <Navigate to="/" replace />;
  return (
    <form onSubmit={f.onSubmit} className="space-y-3">
      <input className={field} name="email" type="email" placeholder="Email" required />
      <input className={field} name="password" type="password" placeholder="Password" required />
      <button className={button} disabled={f.busy}>Log in</button>
      <p role="status">{f.message}</p>
      <Link className="underline" to="/forgot">Forgot password?</Link>
    </form>
  );
}

export function Forgot() {
  const { db } = useAuth();
  const f = useSubmit(async (d) => {
    const { error } = await db.auth.resetPasswordForEmail(String(d.get('email')), { redirectTo: `${location.origin}/reset` });
    return error ? 'Could not send. Try later.' : 'If the account exists, a reset link has been sent.';
  });
  return (
    <form onSubmit={f.onSubmit} className="space-y-3">
      <input className={field} name="email" type="email" placeholder="Email" required />
      <button className={button} disabled={f.busy}>Send reset link</button>
      <p role="status">{f.message}</p>
      <Link className="underline" to="/login">Back to login</Link>
    </form>
  );
}

export function Reset() {
  const { db, session, loading } = useAuth();
  const f = useSubmit(async (d) => {
    const password = String(d.get('password'));
    const invalid = passwordError(password);
    if (invalid) return invalid;
    const { error } = await db.auth.updateUser({ password });
    return error ? error.message : 'Password changed.';
  });
  if (loading) return <p>Loading…</p>;
  if (!session) return <p>Reset link is invalid or expired. <Link className="underline" to="/forgot">Request again</Link></p>;
  return (
    <form onSubmit={f.onSubmit} className="space-y-3">
      <input className={field} name="password" type="password" placeholder="New password" required />
      <button className={button} disabled={f.busy}>Save password</button>
      <p role="status">{f.message}</p>
      <Link className="underline" to="/">Continue</Link>
    </form>
  );
}
