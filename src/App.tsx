import { Route, Routes, Link } from 'react-router-dom';
import { useAuth } from './auth/AuthProvider';
import { Guard } from './auth/Guard';
import { Login, Forgot, Reset } from './auth/Pages';
import { Suppliers } from './owner/Suppliers';
import { Purchases } from './owner/Purchases';
import { Products } from './owner/Products';
import { Labels } from './owner/Labels';
import { Billing } from './billing/Billing';

function Home() {
  const { db, profile } = useAuth();
  return (
    <div className="space-y-3">
      <p>Logged in as {profile?.role}.</p>
      <Link className="block underline" to="/billing">New bill</Link>
      {profile?.role === 'owner' && <Link className="block underline" to="/suppliers">Suppliers and pending payments</Link>}
      {profile?.role === 'owner' && <Link className="block underline" to="/purchases">Purchase bills and stock check</Link>}
      {profile?.role === 'owner' && <Link className="block underline" to="/products">Products, prices and codes</Link>}
      {profile?.role === 'owner' && <Link className="block underline" to="/labels">Barcode labels</Link>}
      <button className="underline" onClick={() => db.auth.signOut()}>Log out</button>
    </div>
  );
}

export default function App() {
  return (
    <main className="mx-auto max-w-md p-4">
      <h1 className="mb-4 text-2xl font-semibold">Shop Stock &amp; Billing</h1>
      <Routes>
        <Route path="/" element={<Guard><Home /></Guard>} />
        <Route path="/suppliers" element={<Guard ownerOnly><Suppliers /></Guard>} />
        <Route path="/purchases" element={<Guard ownerOnly><Purchases /></Guard>} />
        <Route path="/products" element={<Guard ownerOnly><Products /></Guard>} />
        <Route path="/labels" element={<Guard ownerOnly><Labels /></Guard>} />
        <Route path="/billing" element={<Guard><Billing /></Guard>} />
        <Route path="/login" element={<Login />} />
        <Route path="/forgot" element={<Forgot />} />
        <Route path="/reset" element={<Reset />} />
        <Route path="*" element={<p>Page not found. <Link className="underline" to="/">Go home</Link></p>} />
      </Routes>
    </main>
  );
}
