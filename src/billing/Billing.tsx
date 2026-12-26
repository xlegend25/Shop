import { useEffect, useState, type FormEvent } from 'react';
import { useAuth } from '../auth/AuthProvider';
import { findItems, type Item } from '../lib/labels';
import { totals, clampQty, discounted, type CartLine } from '../lib/cart';
import { rupees } from '../lib/money';

type Row = CartLine & { label: string; picked: boolean };
const box = 'rounded border p-2';
const button = 'w-full rounded bg-black p-3 text-white disabled:opacity-50';

export function Billing() {
  const { db, profile } = useAuth();
  const [items, setItems] = useState<Item[]>([]);
  const [cart, setCart] = useState<Row[]>([]);
  const [term, setTerm] = useState('');
  const [kind, setKind] = useState<'percent' | 'amount'>('percent');
  const [value, setValue] = useState(0);
  const [percent, setPercent] = useState(0);
  const [method, setMethod] = useState('cash');
  const [paid, setPaid] = useState(false);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [txn, setTxn] = useState(() => crypto.randomUUID());
  const [rules, setRules] = useState({ staff_discount: false, max_discount_pct: 0 });

  async function load() {
    const { data, error } = await db.from('products').select('id, barcode_no, design_no, name, qty, sell_price_paise').order('barcode_no');
    if (error) setMessage(error.message); else setItems(data as Item[]);
  }
  useEffect(() => {
    void load();
    db.from('shop_rules').select('staff_discount, max_discount_pct').single().then(({ data }) => { if (data) setRules(data); });
  }, [db]);

  const matches = term.trim() ? findItems(items, term) : [];
  const sum = totals(cart, kind, value);

  function change(next: Row[]) { setCart(next); setPaid(false); setTxn(crypto.randomUUID()); }
  function add(item: Item) {
    if (!item.sell_price_paise) return setMessage('Selling price is not set.');
    if (item.qty < 1) return setMessage('Out of stock.');
    const have = cart.find((l) => l.id === item.id);
    if (have && have.qty >= item.qty) return setMessage('No more stock.');
    change(have ? cart.map((l) => (l.id === item.id ? { ...l, qty: l.qty + 1 } : l))
      : [...cart, { id: item.id, qty: 1, price: item.sell_price_paise, list: item.sell_price_paise, stock: item.qty,
        label: `${item.barcode_no} ${item.design_no ?? ''} ${item.name}`, picked: false }]);
    setTerm(''); setMessage('');
  }
  const edit = (id: string, patch: Partial<Row>) => change(cart.map((l) => (l.id === id ? { ...l, ...patch } : l)));
  function scan(e: FormEvent) {
    e.preventDefault();
    if (matches.length === 1) add(matches[0]); else setMessage(matches.length ? 'Choose the right item.' : 'Not found.');
  }
  async function save() {
    setBusy(true); setMessage('Saving…');
    const { data, error } = await db.rpc('complete_sale', { p_txn: txn, p_items: cart.map((l) => ({ id: l.id, qty: l.qty, price: l.price })),
      p_bill_discount: sum.billDiscount, p_total: sum.total, p_method: method });
    if (error) setMessage(error.message);
    else { change([]); setValue(0); setMessage(`Saved ${data}: ${rupees(sum.total)}`); }
    await load(); setBusy(false);
  }
  async function saveRules(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const { error } = await db.from('shop_rules').update(rules).eq('id', 1);
    setMessage(error ? error.message : 'Discount rules saved.');
  }

  return (
    <section className="space-y-3">
      {profile?.role === 'owner' && (
        <details><summary>Staff discount rules</summary>
          <form onSubmit={saveRules} className="space-y-2">
            <label className="block"><input type="checkbox" checked={rules.staff_discount} onChange={(e) => setRules({ ...rules, staff_discount: e.target.checked })} /> Staff may discount</label>
            <label className="block">Maximum % <input className={box} type="number" min="0" max="100" value={rules.max_discount_pct} onChange={(e) => setRules({ ...rules, max_discount_pct: Number(e.target.value) })} /></label>
            <button className={button}>Save rules</button>
          </form></details>
      )}
      <form onSubmit={scan}><input className={`${box} w-full`} autoFocus placeholder="Scan barcode or type design no." value={term} onChange={(e) => setTerm(e.target.value)} /></form>
      {matches.map((i) => <button key={i.id} className="block w-full border-b py-2 text-left" onClick={() => add(i)}>
        {i.barcode_no} · {i.design_no} {i.name} · {i.sell_price_paise ? rupees(i.sell_price_paise) : 'no price'} · stock {i.qty}</button>)}
      {cart.map((l) => (
        <div key={l.id} className="rounded border p-2">
          <label><input type="checkbox" checked={l.picked} onChange={(e) => setCart(cart.map((x) => (x.id === l.id ? { ...x, picked: e.target.checked } : x)))} /> {l.label}</label>
          <div className="flex flex-wrap items-center gap-2">
            <button className={box} onClick={() => edit(l.id, { qty: clampQty(l.qty - 1, l.stock) })}>−</button>
            <input className={`${box} w-16`} aria-label="Quantity" type="number" value={l.qty} onChange={(e) => edit(l.id, { qty: clampQty(Number(e.target.value), l.stock) })} />
            <button className={box} onClick={() => edit(l.id, { qty: clampQty(l.qty + 1, l.stock) })}>+</button>
            <label>₹ <input className={`${box} w-28`} type="number" min="0" value={l.price / 100} onChange={(e) => edit(l.id, { price: Math.max(0, Math.round(Number(e.target.value) * 100)) })} /></label>
            <button className="underline" onClick={() => change(cart.filter((x) => x.id !== l.id))}>Remove</button>
          </div>
        </div>
      ))}
      {cart.some((l) => l.picked) && (
        <div className="flex gap-2"><input className={`${box} w-24`} type="number" placeholder="%" onChange={(e) => setPercent(Number(e.target.value))} />
          <button className={box} onClick={() => change(cart.map((l) => (l.picked ? { ...l, price: discounted(l.list, percent) } : l)))}>Discount selected</button></div>
      )}
      <div className="flex gap-2">
        <select className={box} value={kind} onChange={(e) => { setKind(e.target.value as 'percent' | 'amount'); setValue(0); setPaid(false); setTxn(crypto.randomUUID()); }}>
          <option value="percent">Bill discount %</option><option value="amount">Bill discount ₹</option></select>
        <input className={`${box} w-28`} type="number" min="0" value={value} onChange={(e) => { setValue(Number(e.target.value)); setPaid(false); setTxn(crypto.randomUUID()); }} />
      </div>
      <p>Subtotal {rupees(sum.subtotal)} · Discount {rupees(sum.discount)}</p>
      <p className="text-2xl font-semibold">Total {rupees(sum.total)}</p>
      <select className={`${box} w-full`} value={method} onChange={(e) => { setMethod(e.target.value); setPaid(false); }}><option value="cash">Cash</option><option value="upi">UPI</option></select>
      <label className="block"><input type="checkbox" checked={paid} onChange={(e) => setPaid(e.target.checked)} /> Payment received</label>
      <button className={button} disabled={busy || !paid || !cart.length} onClick={save}>Save bill</button>
      <p role="status">{message}</p>
    </section>
  );
}
