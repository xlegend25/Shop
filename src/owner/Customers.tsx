import { useEffect, useState, type FormEvent } from 'react';
import { useAuth } from '../auth/AuthProvider';
import { toPaise, rupees } from '../lib/money';

type Customer = { id: string; name: string; mobile: string; due_paise: number };
type Row = { id: string; created_at: string; text: string };
const box = 'block w-full rounded border p-3';
const button = 'rounded bg-black px-4 py-3 text-white disabled:opacity-50';

export function Customers() {
  const { db } = useAuth();
  const [list, setList] = useState<Customer[]>([]);
  const [selected, setSelected] = useState('');
  const [history, setHistory] = useState<Row[]>([]);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [ref, setRef] = useState(() => crypto.randomUUID());
  const current = list.find((c) => c.id === selected);

  async function load() {
    const { data, error } = await db.from('customer_balances').select('*').order('name');
    if (error) setMessage(error.message); else setList(data as Customer[]);
  }
  async function loadHistory(id: string) {
    setHistory([]);
    if (!id) return;
    const [back, sales, paid] = await Promise.all([
      db.from('returns').select('id, created_at, refund_paise, credit_adjust_paise, sales!inner(customer_id)').eq('sales.customer_id', id),
      db.from('sales').select('id, created_at, invoice_no, total_paise').eq('customer_id', id),
      db.from('credit_repayments').select('id, created_at, amount_paise, method').eq('customer_id', id),
    ]);
    const error = back.error ?? sales.error ?? paid.error;
    if (error) return setMessage(error.message);
    setHistory([
      ...(back.data ?? []).map((r) => ({ id: r.id, created_at: r.created_at, text: `Return: paid back ${rupees(r.refund_paise)}, udhaar reduced ${rupees(r.credit_adjust_paise)}` })),
      ...(sales.data ?? []).map((s) => ({ id: s.id, created_at: s.created_at, text: `Bill ${s.invoice_no}: ${rupees(s.total_paise)}` })),
      ...(paid.data ?? []).map((p) => ({ id: p.id, created_at: p.created_at, text: `Repaid ${rupees(p.amount_paise)} (${p.method})` })),
    ].sort((a, b) => b.created_at.localeCompare(a.created_at)));
  }
  useEffect(() => { void load(); }, [db]);
  useEffect(() => { void loadHistory(selected); }, [selected]);

  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const d = new FormData(form);
    const row = { name: String(d.get('name')).trim(), mobile: String(d.get('mobile')).trim() };
    if (!row.name || !/^\d{10}$/.test(row.mobile)) return setMessage('Enter name and 10 digit mobile.');
    setBusy(true);
    const { error } = current ? await db.from('customers').update(row).eq('id', current.id) : await db.from('customers').insert(row);
    setMessage(error ? (error.code === '23505' ? 'This mobile is already saved.' : error.message) : 'Saved.');
    if (!error && !current) form.reset();
    await load(); setBusy(false);
  }
  async function repay(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const d = new FormData(form);
    const amount = toPaise(String(d.get('amount')));
    if (!amount) return setMessage('Enter a valid amount.');
    setBusy(true);
    const { error } = await db.rpc('repay_credit', { p_customer: selected, p_amount: amount, p_method: d.get('method'), p_ref: ref });
    if (error) setMessage(error.message);
    else { setMessage('Payment recorded.'); form.reset(); setRef(crypto.randomUUID()); }
    await Promise.all([load(), loadHistory(selected)]);
    setBusy(false);
  }

  return (
    <section className="space-y-3">
      <p>Total customer credit: <b>{rupees(list.reduce((n, c) => n + c.due_paise, 0))}</b></p>
      <select className={box} value={selected} onChange={(e) => { setSelected(e.target.value); setMessage(''); setRef(crypto.randomUUID()); }}>
        <option value="">+ New customer</option>
        {list.map((c) => <option key={c.id} value={c.id}>{c.name} {c.mobile}: {rupees(c.due_paise)}</option>)}
      </select>
      <form key={selected || 'new'} onSubmit={save} className="space-y-2">
        <input className={box} name="name" placeholder="Name" defaultValue={current?.name} required />
        <input className={box} name="mobile" placeholder="Mobile" inputMode="numeric" maxLength={10} defaultValue={current?.mobile} required />
        <button className={button} disabled={busy}>Save customer</button>
      </form>
      {current && current.due_paise > 0 && (
        <form onSubmit={repay} className="space-y-2">
          <input className={box} name="amount" inputMode="decimal" placeholder="Repayment ₹" required />
          <select className={box} name="method"><option value="cash">Cash</option><option value="upi">UPI</option></select>
          <button className={button} disabled={busy}>Record repayment</button>
        </form>
      )}
      <p role="status">{message}</p>
      <ul className="divide-y">{history.map((h) => <li key={h.id} className="py-2">{new Date(h.created_at).toLocaleDateString('en-IN')} · {h.text}</li>)}</ul>
    </section>
  );
}
