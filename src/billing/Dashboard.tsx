import { useEffect, useState } from 'react';
import { useAuth } from '../auth/AuthProvider';
import { rupees } from '../lib/money';

type Data = { stock: number; low_stock: number; sales: number | null; profit: number | null; credit: number | null;
  supplier_paid: number | null; returns_today: number | null; recent: { invoice_no: string; total_paise: number }[] | null;
  months: { month: string; net: number }[] | null };

export function Dashboard() {
  const { db } = useAuth();
  const [d, setD] = useState<Data>();
  const [message, setMessage] = useState('');
  useEffect(() => {
    db.rpc('dashboard').then(({ data, error }) => { if (error) setMessage(error.message); else setD(data as Data); });
  }, [db]);
  if (!d) return <p>{message || 'Loading…'}</p>;
  const money = (v: number | null) => (v === null ? null : rupees(v));
  const cards: [string, string | number | null][] = [["Today's sales", money(d.sales)], ["Today's profit", money(d.profit)],
    ['Total stock', d.stock], ['Low stock items', d.low_stock], ['Customer credit', money(d.credit)],
    ['Supplier paid this month', money(d.supplier_paid)], ['Returns and exchanges today', d.returns_today]];
  const max = Math.max(1, ...(d.months ?? []).map((m) => m.net));
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-2">
        {cards.filter(([, v]) => v !== null).map(([label, v]) => <div key={label} className="rounded border p-2"><p className="text-xs">{label}</p><b>{v}</b></div>)}
      </div>
      {d.recent?.map((r) => <p key={r.invoice_no}>{r.invoice_no} · {rupees(r.total_paise)}</p>)}
      {d.months?.map((m) => (
        <div key={m.month} className="text-xs">{m.month} {rupees(m.net)}
          <div className="h-2 rounded bg-black" style={{ width: `${Math.max(0, (m.net / max) * 100)}%` }} /></div>
      ))}
    </div>
  );
}
