import { useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../auth/AuthProvider';
import { findItems, type Item } from '../lib/labels';
import { totals, clampQty, discounted, type CartLine } from '../lib/cart';
import { rupees } from '../lib/money';
import { splitPayments, upiLink, type Split } from '../lib/payment';
import { UpiQr } from './UpiQr';

const noPay: Split = { cash: '', upi: '', credit: '' };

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
  const [pay, setPay] = useState<Split>(noPay);
  const [customer, setCustomer] = useState({ name: '', mobile: '' });
  const [paid, setPaid] = useState(false);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [lastBill, setLastBill] = useState('');
  const [txn, setTxn] = useState(() => crypto.randomUUID());
  const [rules, setRules] = useState({ staff_discount: false, max_discount_pct: 0, upi_id: '', shop_name: '', address: '', phone: '', logo: '', return_days: 7, exchange_refund: false });

  async function load() {
    const { data, error } = await db.from('products').select('id, barcode_no, design_no, name, qty, sell_price_paise').order('barcode_no');
    if (error) setMessage(error.message); else setItems(data as Item[]);
  }
  useEffect(() => {
    void load();
    db.from('shop_rules').select('staff_discount, max_discount_pct, upi_id, shop_name, address, phone, logo, return_days, exchange_refund').single().then(({ data }) => { if (data) setRules(data); });
  }, [db]);

  const matches = term.trim() ? findItems(items, term) : [];
  const sum = totals(cart, kind, value);
  const split = splitPayments(sum.total, pay);
  const link = upiLink(rules.upi_id, rules.shop_name, Math.round(Number(pay.upi || 0) * 100));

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
    const { data, error } = await db.rpc('complete_sale_split', { p_txn: txn, p_items: cart.map((l) => ({ id: l.id, qty: l.qty, price: l.price })),
      p_bill_discount: sum.billDiscount, p_total: sum.total, p_payments: split.payments, p_name: customer.name, p_mobile: customer.mobile });
    if (error) setMessage(error.message);
    else { setLastBill(String(data)); change([]); setValue(0); setPay(noPay); setCustomer({ name: '', mobile: '' }); setMessage(`Saved ${data}: ${rupees(sum.total)}`); }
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
        <details><summary>Shop, discount and UPI settings</summary>
          <form onSubmit={saveRules} className="space-y-2">
            <label className="block"><input type="checkbox" checked={rules.staff_discount} onChange={(e) => setRules({ ...rules, staff_discount: e.target.checked })} /> Staff may discount</label>
            <label className="block">Maximum % <input className={box} type="number" min="0" max="100" value={rules.max_discount_pct} onChange={(e) => setRules({ ...rules, max_discount_pct: Number(e.target.value) })} /></label>
            <input className={`${box} w-full`} placeholder="Shop name" value={rules.shop_name} onChange={(e) => setRules({ ...rules, shop_name: e.target.value })} />
            <input className={`${box} w-full`} placeholder="Merchant UPI ID" value={rules.upi_id} onChange={(e) => setRules({ ...rules, upi_id: e.target.value.trim() })} />
            <input className={`${box} w-full`} placeholder="Address" value={rules.address} onChange={(e) => setRules({ ...rules, address: e.target.value })} />
            <input className={`${box} w-full`} placeholder="Phone" value={rules.phone} onChange={(e) => setRules({ ...rules, phone: e.target.value })} />
            <label className="block">Logo (under 100 KB) <input type="file" accept="image/png,image/jpeg" onChange={(e) => {
              const file = e.target.files?.[0];
              if (!file) return;
              if (file.size > 100000) return setMessage('Logo must be under 100 KB.');
              const reader = new FileReader();
              reader.onload = () => setRules((r) => ({ ...r, logo: String(reader.result) }));
              reader.readAsDataURL(file);
            }} /></label>
            <label className="block">Return days <input className={box} type="number" min="0" value={rules.return_days} onChange={(e) => setRules({ ...rules, return_days: Number(e.target.value) })} /></label>
            <label className="block"><input type="checkbox" checked={rules.exchange_refund} onChange={(e) => setRules({ ...rules, exchange_refund: e.target.checked })} /> Staff may refund money on exchange</label>
            <button className={button}>Save settings</button>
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
      {(['cash', 'upi', 'credit'] as const).map((m) => (
        <div key={m} className="flex items-center gap-2">
          <label className="flex-1">{m.toUpperCase()} ₹ <input className={`${box} w-32`} type="number" min="0" step="0.01" value={pay[m]}
            onChange={(e) => { setPay({ ...pay, [m]: e.target.value }); setPaid(false); }} /></label>
          <button className={box} onClick={() => { setPay({ ...noPay, [m]: String(sum.total / 100) }); setPaid(false); }}>Full</button>
        </div>
      ))}
      <p>Remaining {rupees(split.remaining)}</p>
      <input className={`${box} w-full`} placeholder="Customer name (needed for credit)" value={customer.name} onChange={(e) => setCustomer({ ...customer, name: e.target.value })} />
      <input className={`${box} w-full`} inputMode="numeric" maxLength={10} placeholder="Mobile (10 digits)" value={customer.mobile} onChange={(e) => setCustomer({ ...customer, mobile: e.target.value })} />
      {link && <UpiQr link={link} />}
      <label className="block"><input type="checkbox" checked={paid} onChange={(e) => setPaid(e.target.checked)} /> Payment checked and confirmed</label>
      <button className={button} disabled={busy || !paid || !cart.length || !split.valid} onClick={save}>Save bill</button>
      <p role="status">{message}</p>
      {lastBill && <Link className="block underline" to={`/invoices/${lastBill}`}>Print or share {lastBill}</Link>}
    </section>
  );
}
