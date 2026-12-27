import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { useAuth } from '../auth/AuthProvider';
import { findItems, type Item } from '../lib/labels';
import { rupees } from '../lib/money';
import { syncQueue, reserved, type Pending } from './queue';
import { all, put, remove, replaceAll } from './store';

const box = 'w-full rounded border p-2';
const button = 'rounded bg-black px-4 py-3 text-white disabled:opacity-50';

export function Offline() {
  const { db, session, profile } = useAuth();
  const user = session!.user.id;
  const [online, setOnline] = useState(navigator.onLine);
  const [items, setItems] = useState<Item[]>([]);
  const [queue, setQueue] = useState<Pending[]>([]);
  const [cart, setCart] = useState<Record<string, number>>({});
  const [term, setTerm] = useState('');
  const [method, setMethod] = useState<'cash' | 'upi'>('cash');
  const [message, setMessage] = useState('');
  const [flags, setFlags] = useState<{ invoice_no: string; sync_note: string }[]>([]);
  const syncing = useRef(false);

  const sync = useCallback(async () => {
    if (syncing.current) return;
    syncing.current = true;
    try {
      if (navigator.onLine) {
        const mine = (await all<Pending>('queue')).filter((p) => p.user === user);
        const sent = await syncQueue(mine, async (p) => {
          const { error, status } = await db.rpc('sync_offline_sale', { p_txn: p.txn, p_items: p.items, p_total: p.total, p_method: p.method });
          if (error && (!status || status === 401 || status >= 500)) throw error;
          return error?.message ?? null;
        }, (txn) => remove('queue', txn), (p) => put('queue', p));
        if (sent) setMessage(`${sent} bill(s) synced.`);
        const { data } = await db.from('products').select('id, barcode_no, design_no, name, qty, sell_price_paise');
        if (data) await replaceAll('products', data);
        if (profile?.role === 'owner') {
          const r = await db.from('sales').select('invoice_no, sync_note').not('sync_note', 'is', null).order('created_at', { ascending: false }).limit(20);
          setFlags(r.data ?? []);
        }
      }
      setItems(await all<Item>('products'));
      setQueue((await all<Pending>('queue')).filter((p) => p.user === user));
    } catch { setMessage('Could not sync or read local data. Pending bills are kept.'); }
    finally { syncing.current = false; }
  }, [db, user, profile]);

  useEffect(() => {
    const change = () => { setOnline(navigator.onLine); void sync(); };
    addEventListener('online', change); addEventListener('offline', change);
    void sync();
    return () => { removeEventListener('online', change); removeEventListener('offline', change); };
  }, [sync]);

  const left = (i: Item) => i.qty - reserved(queue, i.id);
  const chosen = items.filter((i) => cart[i.id]);
  const total = chosen.reduce((n, i) => n + i.sell_price_paise! * cart[i.id], 0);
  function add(i: Item) {
    if (!i.sell_price_paise || (cart[i.id] ?? 0) >= left(i)) return setMessage('No price or no more stock.');
    setCart({ ...cart, [i.id]: (cart[i.id] ?? 0) + 1 }); setTerm(''); setMessage('');
  }
  function scan(e: FormEvent) {
    e.preventDefault();
    const found = findItems(items, term);
    if (term.trim() && found.length === 1) add(found[0]); else setMessage('Choose an item from the list.');
  }
  async function save() {
    const sale: Pending = { txn: crypto.randomUUID(), user, at: new Date().toISOString(), total, method,
      items: chosen.map((i) => ({ id: i.id, qty: cart[i.id], price: i.sell_price_paise! })) };
    try {
      await put('queue', sale);
      setCart({}); setQueue((q) => [...q, sale]);
      setMessage(`Saved on this device: OFF-${sale.txn.slice(0, 6).toUpperCase()} ${rupees(total)}`);
      await sync();
    } catch { setMessage('Could not save. Keep the cart and try again.'); }
  }

  return (
    <section className="space-y-3">
      <p className="font-semibold">{online ? 'Online' : 'Offline'} · Pending sync: {queue.length}</p>
      <p className="text-sm">No discount or udhaar here. Payment must be confirmed by you.</p>
      <form onSubmit={scan}><input className={box} placeholder="Scan barcode or design no." value={term} onChange={(e) => setTerm(e.target.value)} /></form>
      {term.trim() && findItems(items, term).map((i) => <button key={i.id} className="block w-full border-b py-2 text-left" onClick={() => add(i)}>
        {i.barcode_no} · {i.design_no} {i.name} · stock {left(i)}</button>)}
      {chosen.map((i) => <p key={i.id}>{i.name} × {cart[i.id]} = {rupees(i.sell_price_paise! * cart[i.id])}{' '}
        <button className="underline" onClick={() => setCart({ ...cart, [i.id]: cart[i.id] - 1 })}>Less</button></p>)}
      <p className="text-2xl font-semibold">Total {rupees(total)}</p>
      <select className={box} value={method} onChange={(e) => setMethod(e.target.value as 'cash' | 'upi')}><option value="cash">Cash received</option><option value="upi">UPI checked</option></select>
      <button className={button} disabled={!chosen.length} onClick={save}>Save bill</button>{' '}
      <button className={button} disabled={!online || !queue.length} onClick={sync}>Sync now</button>
      <p role="status">{message}</p>
      {queue.map((p) => <p key={p.txn}>Pending OFF-{p.txn.slice(0, 6).toUpperCase()} {rupees(p.total)} {p.error && <span className="text-red-700">{p.error}</span>}</p>)}
      {flags.map((f) => <p key={f.invoice_no} className="text-red-700">{f.invoice_no}: {f.sync_note}</p>)}
    </section>
  );
}
