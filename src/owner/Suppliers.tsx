import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { useAuth } from '../auth/AuthProvider';
import { toPaise, rupees } from '../lib/money';

type Supplier = { id: string; name: string; mobile: string | null; address: string | null; pending_paise: number };
type Entry = { id: string; kind: 'invoice' | 'payment'; amount_paise: number; reference: string | null; entry_date: string };
const field = 'block w-full rounded border p-3';
const button = 'rounded bg-black px-4 py-3 text-white disabled:opacity-50';

export function Suppliers() {
  const { db } = useAuth();
  const [list, setList] = useState<Supplier[]>([]);
  const [selected, setSelected] = useState<string>();
  const [entries, setEntries] = useState<Entry[]>([]);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [ref, setRef] = useState(() => crypto.randomUUID());
  const current = list.find((s) => s.id === selected);

  const load = useCallback(async () => {
    const { data, error } = await db.from('supplier_balances').select('*').order('name');
    if (error) setMessage(error.message); else setList(data as Supplier[]);
  }, [db]);
  useEffect(() => { void load(); }, [load]);

  const loadEntries = useCallback(async () => {
    setEntries([]);
    if (!selected) return;
    const { data, error } = await db.from('supplier_entries').select('*')
      .eq('supplier_id', selected).order('created_at', { ascending: false });
    if (error) setMessage(error.message); else setEntries(data as Entry[]);
  }, [db, selected]);
  useEffect(() => { void loadEntries(); }, [loadEntries]);

  async function saveSupplier(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const d = Object.fromEntries(new FormData(form)) as Record<string, string>;
    const row = { name: d.name.trim(), mobile: d.mobile.trim(), address: d.address.trim() };
    setBusy(true);
    const { error } = current
      ? await db.from('suppliers').update(row).eq('id', current.id)
      : await db.from('suppliers').insert(row);
    setMessage(error ? error.message : 'Saved.');
    if (!error && !current) form.reset();
    await load();
    setBusy(false);
  }

  async function addEntry(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const d = new FormData(form);
    const amount = toPaise(String(d.get('amount')));
    const reference = String(d.get('reference')).trim();
    if (!amount) return setMessage('Enter a valid amount.');
    if (d.get('kind') === 'invoice' && !reference) return setMessage('Invoice number is required.');
    setBusy(true);
    const { error } = await db.from('supplier_entries')
      .insert({ supplier_id: selected, kind: d.get('kind'), amount_paise: amount, reference, client_ref: ref });
    if (error) setMessage(error.code === '23505' ? 'Already recorded. Check the history.' : error.message);
    else { setMessage('Recorded.'); form.reset(); setRef(crypto.randomUUID()); }
    await Promise.all([load(), loadEntries()]);
    setBusy(false);
  }

  return (
    <section className="space-y-4">
      <p>Total pending: <b>{rupees(list.reduce((n, s) => n + s.pending_paise, 0))}</b></p>
      <select className={field} value={selected ?? ''} onChange={(e) => { setSelected(e.target.value || undefined); setMessage(''); }}>
        <option value="">+ New supplier</option>
        {list.map((s) => <option key={s.id} value={s.id}>{s.name}: {rupees(s.pending_paise)}</option>)}
      </select>
      <form key={selected ?? 'new'} onSubmit={saveSupplier} className="space-y-2">
        <input className={field} name="name" placeholder="Name" defaultValue={current?.name} required />
        <input className={field} name="mobile" placeholder="Mobile" defaultValue={current?.mobile ?? ''} />
        <input className={field} name="address" placeholder="Address" defaultValue={current?.address ?? ''} />
        <button className={button} disabled={busy}>Save supplier</button>
      </form>
      <p role="status">{message}</p>
      {current && (
        <>
          <form key={current.id} onSubmit={addEntry} className="space-y-2">
            <select className={field} name="kind"><option value="invoice">Purchase invoice</option><option value="payment">Payment</option></select>
            <input className={field} name="amount" inputMode="decimal" placeholder="Amount ₹" required />
            <input className={field} name="reference" placeholder="Invoice no. / payment note" />
            <button className={button} disabled={busy}>Record</button>
          </form>
          <ul className="divide-y">
            {entries.map((x) => <li key={x.id} className="py-2">{x.entry_date} · {x.kind} · {rupees(x.amount_paise)} {x.reference}</li>)}
          </ul>
        </>
      )}
    </section>
  );
}
