import { useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../auth/AuthProvider';
import { rupees } from '../lib/money';
import { returnValue } from '../lib/refund';
import { exchangeDifference } from '../lib/exchange';
import { findItems, type Item } from '../lib/labels';

type Line = { id: string; qty: number; net_paise: number; products: { name: string }; return_items: { qty: number }[] };
type Sale = { id: string; sale_items: Line[] };
const box = 'w-full rounded border p-2';
const empty = { line: '', qty: 1, condition: 'saleable', newId: '', newQty: 1, price: 0, method: 'cash', surplus: 'store', name: '', mobile: '' };

export function Exchange() {
  const { db } = useAuth();
  const [sale, setSale] = useState<Sale>();
  const [items, setItems] = useState<Item[]>([]);
  const [f, setF] = useState(empty);
  const [term, setTerm] = useState('');
  const [message, setMessage] = useState('');
  const [done, setDone] = useState('');
  const [busy, setBusy] = useState(false);
  const [ref, setRef] = useState(() => crypto.randomUUID());
  const set = (patch: Partial<typeof empty>) => setF((old) => ({ ...old, ...patch }));

  const loadItems = () => db.from('products').select('id, barcode_no, design_no, name, qty, sell_price_paise')
    .then(({ data }) => setItems((data ?? []) as Item[]));
  useEffect(() => { void loadItems(); }, [db]);

  async function find(e: FormEvent<HTMLFormElement>) {
    e.preventDefault(); setSale(undefined); setF(empty); setDone(''); setMessage('');
    const no = String(new FormData(e.currentTarget).get('invoice')).trim().toUpperCase();
    const { data, error } = await db.from('sales').select('id, sale_items(id, qty, net_paise, products(name), return_items(qty))')
      .eq('invoice_no', no).maybeSingle();
    if (error || !data) return setMessage(error?.message ?? 'Bill not found.');
    setSale(data as unknown as Sale); setRef(crypto.randomUUID());
  }
  const line = sale?.sale_items.find((l) => l.id === f.line);
  const returned = line ? line.return_items.reduce((n, r) => n + r.qty, 0) : 0;
  const value = line ? returnValue(line.net_paise, line.qty, returned, f.qty) : 0;
  const total = Math.round(f.price * 100) * f.newQty;
  const diff = exchangeDifference(value, total);
  const chosen = items.find((i) => i.id === f.newId);

  async function submit() {
    setBusy(true);
    const { data, error } = await db.rpc('create_exchange', { p_ref: ref, p_sale: sale!.id,
      p_old: [{ id: f.line, qty: f.qty, condition: f.condition }], p_new: [{ id: f.newId, qty: f.newQty, price: Math.round(f.price * 100) }],
      p_new_total: total, p_method: f.method, p_surplus: f.surplus, p_name: f.name, p_mobile: f.mobile });
    if (error) setMessage(error.message);
    else { setDone(String(data)); setMessage('Exchange saved. Unpaid udhaar on the old bill is adjusted first, so check the new bill and customer balance.'); setSale(undefined); setF(empty); await loadItems(); }
    setBusy(false);
  }

  return (
    <section className="space-y-3">
      <form onSubmit={find}><input className={box} name="invoice" placeholder="Original invoice no." required /></form>
      {sale && (
        <>
          <select className={box} value={f.line} onChange={(e) => set({ line: e.target.value, qty: 1 })}>
            <option value="">Old item</option>
            {sale.sale_items.map((l) => <option key={l.id} value={l.id}>{l.products.name} (sold {l.qty}, returned {l.return_items.reduce((n, r) => n + r.qty, 0)})</option>)}
          </select>
          <label className="block">Old qty<input className={box} type="number" min="1" value={f.qty} onChange={(e) => set({ qty: Math.max(1, Math.trunc(Number(e.target.value))) })} /></label>
          <select className={box} value={f.condition} onChange={(e) => set({ condition: e.target.value })}><option value="saleable">Saleable</option><option value="damaged">Damaged</option></select>
          <input className={box} placeholder="Scan new barcode or design no." value={term} onChange={(e) => setTerm(e.target.value)} />
          {term.trim() && findItems(items, term).map((i) => (
            <button key={i.id} className="block w-full border-b py-2 text-left" disabled={!i.sell_price_paise || i.qty < 1}
              onClick={() => { set({ newId: i.id, price: i.sell_price_paise! / 100 }); setTerm(''); }}>
              {i.barcode_no} · {i.design_no} {i.name} · stock {i.qty}</button>
          ))}
          {chosen && <p>New: {chosen.barcode_no} {chosen.name}</p>}
          <label className="block">New qty<input className={box} type="number" min="1" value={f.newQty} onChange={(e) => set({ newQty: Math.max(1, Math.trunc(Number(e.target.value))) })} /></label>
          <label className="block">Exchange price per piece ₹<input className={box} type="number" min="0" value={f.price} onChange={(e) => set({ price: Math.max(0, Number(e.target.value)) })} /></label>
          <p>Old paid {rupees(value)} · New {rupees(total)}</p>
          <p className="text-xl font-semibold">{diff.surplus ? `Balance to customer ${rupees(diff.surplus)}` : `Customer pays ${rupees(diff.pay)}`}</p>
          <select className={box} value={f.method} onChange={(e) => set({ method: e.target.value })}><option value="cash">Pays by cash</option><option value="upi">Pays by UPI</option></select>
          {diff.surplus > 0 && (
            <>
              <select className={box} value={f.surplus} onChange={(e) => set({ surplus: e.target.value })}>
                <option value="store">Store credit</option><option value="cash">Refund cash</option><option value="upi">Refund UPI</option></select>
              <input className={box} placeholder="Customer name (if not on bill)" value={f.name} onChange={(e) => set({ name: e.target.value })} />
              <input className={box} placeholder="Mobile (10 digits)" maxLength={10} value={f.mobile} onChange={(e) => set({ mobile: e.target.value })} />
            </>
          )}
          <button className="w-full rounded bg-black p-3 text-white disabled:opacity-50" disabled={busy || !line || !chosen} onClick={submit}>Confirm exchange</button>
        </>
      )}
      <p role="status">{message}</p>
      {done && <Link className="underline" to={`/invoices/${done}`}>Open new bill {done}</Link>}
    </section>
  );
}
