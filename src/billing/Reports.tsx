import { useState } from 'react';
import { useAuth } from '../auth/AuthProvider';
import { toCsv, cell, heading, type ReportRow } from '../lib/csv';

const kinds = { daily: 'Daily sales', monthly: 'Monthly sales', yearly: 'Yearly sales', products: 'Product-wise sales', profit: 'Profit',
  purchases: 'Purchases', stock_value: 'Stock valuation', low_stock: 'Low stock', dead_stock: 'Dead stock', suppliers: 'Supplier dues',
  credit: 'Customer credit', returns: 'Returns', exchanges: 'Exchanges', payments: 'Payment methods' };
const box = 'w-full rounded border p-2';
const button = 'rounded bg-black px-4 py-2 text-white disabled:opacity-50';
const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());

export function Reports() {
  const { db } = useAuth();
  const [kind, setKind] = useState('daily');
  const [from, setFrom] = useState(() => `${today().slice(0, 8)}01`);
  const [to, setTo] = useState(today);
  const [rows, setRows] = useState<ReportRow[]>([]);
  const [message, setMessage] = useState('');
  async function run() {
    setRows([]); setMessage('Loading…');
    const { data, error } = await db.rpc('report', { p_kind: kind, p_from: from, p_to: to });
    if (error) return setMessage(error.message);
    setRows(data as ReportRow[]); setMessage((data as ReportRow[]).length ? '' : 'No records.');
  }
  function download() {
    const url = URL.createObjectURL(new Blob(['\uFEFF' + toCsv(rows)], { type: 'text/csv' }));
    Object.assign(document.createElement('a'), { href: url, download: `${kind}-${from}-${to}.csv` }).click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  return (
    <section className="space-y-3">
      <div className="no-print space-y-2">
        <select className={box} value={kind} onChange={(e) => { setKind(e.target.value); setRows([]); }}>
          {Object.entries(kinds).map(([k, label]) => <option key={k} value={k}>{label}</option>)}</select>
        <input className={box} type="date" aria-label="From" value={from} onChange={(e) => { setFrom(e.target.value); setRows([]); }} />
        <input className={box} type="date" aria-label="To" value={to} onChange={(e) => { setTo(e.target.value); setRows([]); }} />
        <button className={button} onClick={run}>Show</button>{' '}
        <button className={button} disabled={!rows.length} onClick={download}>CSV (Excel)</button>{' '}
        <button className={button} disabled={!rows.length} onClick={() => window.print()}>PDF</button>
      </div>
      <p role="status">{message}</p>
      {rows.length > 0 && (
        <div className="overflow-x-auto"><table className="w-full text-sm">
          <thead><tr>{Object.keys(rows[0]).map((k) => <th key={k} className="border p-1">{heading(k)}</th>)}</tr></thead>
          <tbody>{rows.map((r, i) => <tr key={i}>{Object.entries(r).map(([k, v]) => <td key={k} className="border p-1">{cell(k, v)}</td>)}</tr>)}</tbody>
        </table></div>
      )}
    </section>
  );
}
