import { Route, Routes, Link } from 'react-router-dom';
import { useAuth } from './auth/AuthProvider';
import { Guard } from './auth/Guard';
import { Login, Forgot, Reset } from './auth/Pages';
import { Suppliers } from './owner/Suppliers';
import { Purchases } from './owner/Purchases';
import { Products } from './owner/Products';
import { Labels } from './owner/Labels';
import { Customers } from './owner/Customers';
import { Billing } from './billing/Billing';
import { Returns } from './billing/Returns';
import { Exchange } from './billing/Exchange';
import { Stock } from './billing/Stock';
import { Reports } from './billing/Reports';
import { Offline } from './offline/Offline';
import { Dashboard } from './billing/Dashboard';
import { Staff } from './owner/Staff';
import { Backup } from './owner/Backup';
import { Preferences } from './i18n/Preferences';
import { Invoice, Invoices } from './billing/Invoice';

function Home() {
  const { db, profile } = useAuth();
  return (
    <div className="space-y-3">
      <p>Logged in as {profile?.role}.</p>
      <Dashboard />
      <Link className="block underline" to="/billing">New bill</Link>
      <Link className="block underline" to="/offline">Offline billing</Link>
      <Link className="block underline" to="/returns">Return</Link>
      <Link className="block underline" to="/exchange">Exchange</Link>
      <Link className="block underline" to="/stock">Stock</Link>
      <Link className="block underline" to="/reports">Reports</Link>
      {profile?.role === 'owner' && <Link className="block underline" to="/staff">Staff permissions</Link>}
      {profile?.role === 'owner' && <Link className="block underline" to="/backup">Backup and history</Link>}
      <Link className="block underline" to="/invoices">Bills and receipts</Link>
      {profile?.role === 'owner' && <Link className="block underline" to="/suppliers">Suppliers and pending payments</Link>}
      {profile?.role === 'owner' && <Link className="block underline" to="/purchases">Purchase bills and stock check</Link>}
      {profile?.role === 'owner' && <Link className="block underline" to="/products">Products, prices and codes</Link>}
      {profile?.role === 'owner' && <Link className="block underline" to="/labels">Barcode labels</Link>}
      {profile?.role === 'owner' && <Link className="block underline" to="/customers">Customers and credit</Link>}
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
        <Route path="/customers" element={<Guard ownerOnly><Customers /></Guard>} />
        <Route path="/invoices" element={<Guard><Invoices /></Guard>} />
        <Route path="/invoices/:no" element={<Guard><Invoice /></Guard>} />
        <Route path="/returns" element={<Guard><Returns /></Guard>} />
        <Route path="/exchange" element={<Guard><Exchange /></Guard>} />
        <Route path="/stock" element={<Guard><Stock /></Guard>} />
        <Route path="/staff" element={<Guard ownerOnly><Staff /></Guard>} />
        <Route path="/reports" element={<Guard><Reports /></Guard>} />
        <Route path="/offline" element={<Guard><Offline /></Guard>} />
        <Route path="/backup" element={<Guard ownerOnly><Backup /></Guard>} />
        <Route path="/login" element={<Login />} />
        <Route path="/forgot" element={<Forgot />} />
        <Route path="/reset" element={<Reset />} />
        <Route path="*" element={<p>Page not found. <Link className="underline" to="/">Go home</Link></p>} />
      </Routes>
      <Preferences />
    </main>
  );
}
