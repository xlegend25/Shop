import { useState, type FormEvent } from 'react';
import { useAuth } from '../auth/AuthProvider';
import { rupees } from '../lib/money';
import { returnValue } from '../lib/refund';

type Line = { id: string; qty: number; net_paise: number; products: { name: string; design_no: string | null }; return_items: { qty: number }[] };
type Sale = { id: string; invoice_no: string; sale_items: Line[] };
type Pick = { qty: number; condition: 'saleable' | 'damaged' };
const box = 'w-full rounded border p-2';

export function Returns() {
  const { db } = useAuth();
  const [sale, setSale] = useState<Sale>();
  const [picks, setPicks] = useState<Record<string, Pick>>({});
  const [reason, setReason] = useState('');
  const [method, setMethod] = useState('cash');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [ref, setRef] = useState(() => crypto.randomUUID());

  async function find(invoice: string) {
    setSale(undefined); setPicks({});
    const { data, error } = await db.from('sales')
      .select('id, invoice_no, sale_items(id, qty, net_paise, products(name, design_no), return_items(qty))')
      .eq('invoice_no', invoice).maybeSingle();
    if (error || !data) return setMessage(error?.message ?? 'Bill not found.');
    setSale(data as unknown as Sale); setRef(crypto.randomUUID());
  }
  function search(e: FormEvent<HTMLFormElement>) {
    e.preventDefault(); setMessage('');
    void find(String(new FormData(e.currentTarget).get('invoice')).trim().toUpperCase());
  }
  const returned = (l: Line) => l.return_items.reduce((n, r) => n + r.qty, 0);
  const chosen = (sale?.sale_items ?? []).filter((l) => (picks[l.id]?.qty ?? 0) > 0);
  const value = chosen.reduce((n, l) => n + returnValue(l.net_paise, l.qty, returned(l), picks[l.id].qty), 0);

  async function submit() {
    setBusy(true);
    const { data, error } = await db.rpc('create_return', { p_ref: ref, p_sale: sale!.id, p_reason: reason, p_method: method,
      p_items: chosen.map((l) => ({ id: l.id, ...picks[l.id] })) });
    if (error) setMessage(error.message);
    else { setMessage(`Return saved. Pay back ${rupees(Number(data))} by ${method}. Return value ${rupees(value)}; any difference reduced udhaar.`); setReason(''); await find(sale!.invoice_no); }
    setBusy(false);
  }

  return (
    <section className="space-y-3">
      <form onSubmit={search}><input className={box} name="invoice" placeholder="Invoice no. e.g. INV-000001" required /></form>
      {sale?.sale_items.map((l) => {
        const left = l.qty - returned(l);
        const pick = picks[l.id] ?? { qty: 0, condition: 'saleable' as const };
        return (
          <div key={l.id} className="rounded border p-2">
            <p>{l.products.design_no} {l.products.name} · sold {l.qty}, can return {left}</p>
            <div className="flex gap-2">
              <input className={box} aria-label="Return quantity" type="number" min="0" max={left} value={pick.qty} disabled={!left}
                onChange={(e) => setPicks({ ...picks, [l.id]: { ...pick, qty: Math.min(left, Math.max(0, Math.trunc(Number(e.target.value)))) } })} />
              <select className={box} value={pick.condition} onChange={(e) => setPicks({ ...picks, [l.id]: { ...pick, condition: e.target.value as Pick['condition'] } })}>
                <option value="saleable">Saleable</option><option value="damaged">Damaged</option></select>
            </div>
          </div>
        );
      })}
      {sale && (
        <>
          <input className={box} placeholder="Return reason" value={reason} onChange={(e) => setReason(e.target.value)} />
          <select className={box} value={method} onChange={(e) => setMethod(e.target.value)}><option value="cash">Refund by cash</option><option value="upi">Refund by UPI</option></select>
          <p>Return value {rupees(value)}</p>
          <button className="w-full rounded bg-black p-3 text-white disabled:opacity-50" disabled={busy || !chosen.length || !reason.trim()} onClick={submit}>Confirm return</button>
        </>
      )}
      <p role="status">{message}</p>
    </section>
  );
}
