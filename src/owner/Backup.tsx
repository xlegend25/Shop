import { useState } from 'react';
import { useAuth } from '../auth/AuthProvider';

type Entry = { id: number | string; at: string; text: string };
const button = 'rounded bg-black px-4 py-2 text-white disabled:opacity-50';

export function Backup() {
  const { db } = useAuth();
  const [list, setList] = useState<Entry[]>([]);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  async function exportAll() {
    setBusy(true);
    const { data, error } = await db.rpc('export_all');
    setBusy(false);
    if (error) return setMessage(error.message);
    const url = URL.createObjectURL(new Blob([JSON.stringify(data)], { type: 'application/json' }));
    Object.assign(document.createElement('a'), { href: url, download: `shop-export-${new Date().toISOString().slice(0, 10)}.json` }).click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    setMessage('Downloaded. Keep it private: it contains costs and customer numbers.');
  }
  async function history() {
    const { data, error } = await db.from('audit_log').select('*').order('id', { ascending: false }).limit(100);
    if (error) return setMessage(error.message);
    setList(data.map((x) => ({ id: x.id, at: x.at, text: `${x.table_name} ${x.action} by ${x.user_id?.slice(0, 8) ?? 'system'}: ${JSON.stringify(x.before)} → ${JSON.stringify(x.after)}` })));
  }
  async function stock() {
    const { data, error } = await db.from('stock_movements').select('id, created_at, delta, reason, products(barcode_no, name)').order('created_at', { ascending: false }).limit(100);
    if (error) return setMessage(error.message);
    const rows = data as unknown as { id: string; created_at: string; delta: number; reason: string; products: { barcode_no: number; name: string } }[];
    setList(rows.map((x) => ({ id: x.id, at: x.created_at, text: `${x.products.barcode_no} ${x.products.name}: ${x.delta > 0 ? '+' : ''}${x.delta} (${x.reason})` })));
  }
  return (
    <section className="space-y-3">
      <button className={button} disabled={busy} onClick={exportAll}>Export all records</button>{' '}
      <button className={button} onClick={history}>Change history</button>{' '}
      <button className={button} onClick={stock}>Stock history</button>
      <p role="status">{message}</p>
      <ul className="divide-y text-xs">{list.map((e) => <li key={e.id} className="break-all py-2">{new Date(e.at).toLocaleString('en-IN')} · {e.text}</li>)}</ul>
    </section>
  );
}
