import { useEffect, useState, type FormEvent } from 'react';
import { useAuth } from '../auth/AuthProvider';
import { can } from '../lib/access';
import { findItems, type Item } from '../lib/labels';
import { rupees, toPaise } from '../lib/money';

type Row = Item & { product_costs: { cost_paise: number } | null };
const box = 'w-full rounded border p-2';
const button = 'rounded bg-black px-4 py-2 text-white';

export function Stock() {
  const { db, profile } = useAuth();
  const [list, setList] = useState<Row[]>([]);
  const [suppliers, setSuppliers] = useState<{ id: string; name: string; pending_paise: number }[]>([]);
  const [term, setTerm] = useState('');
  const [message, setMessage] = useState('');
  const load = () => db.from('products').select('id, barcode_no, design_no, name, qty, sell_price_paise, product_costs(cost_paise)').order('barcode_no')
    .then(({ data, error }) => { if (error) setMessage(error.message); else setList(data as unknown as Row[]); });
  useEffect(() => {
    void load();
    if (can(profile, 'view_supplier')) db.from('supplier_balances').select('id, name, pending_paise').then(({ data }) => setSuppliers(data ?? []));
  }, [db, profile]);

  async function setPrice(e: FormEvent<HTMLFormElement>, id: string) {
    e.preventDefault();
    const price = toPaise(String(new FormData(e.currentTarget).get('price')));
    if (!price) return setMessage('Enter a valid price.');
    const { error } = await db.rpc('set_price', { p_id: id, p_price: price });
    setMessage(error ? error.message : 'Price saved.');
    await load();
  }
  async function add(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const d = new FormData(form);
    const cost = toPaise(String(d.get('cost')));
    if (!cost) return setMessage('Enter a valid purchase price.');
    const { data, error } = await db.rpc('add_product', { p_name: d.get('name'), p_design: d.get('design'), p_qty: Number(d.get('qty')), p_cost: cost, p_price: null });
    setMessage(error ? error.message : `Added. Barcode ${data}`);
    if (!error) form.reset();
    await load();
  }

  return (
    <section className="space-y-3">
      {can(profile, 'add_stock') && (
        <details><summary>Add stock</summary>
          <form onSubmit={add} className="space-y-2">
            <input className={box} name="name" placeholder="Name" required />
            <input className={box} name="design" placeholder="Design no." />
            <input className={box} name="qty" type="number" min="1" placeholder="Quantity" required />
            <input className={box} name="cost" inputMode="decimal" placeholder="Purchase price ₹" required />
            <button className={button}>Add</button>
          </form></details>
      )}
      <input className={box} placeholder="Barcode or design no." value={term} onChange={(e) => setTerm(e.target.value)} />
      <p role="status">{message}</p>
      {findItems(list, term).map((p) => (
        <div key={p.id} className="border-b py-2">
          <p>{p.barcode_no} · {p.design_no} {p.name} · stock {p.qty} · {p.sell_price_paise ? rupees(p.sell_price_paise) : 'no price'}
            {can(profile, 'view_cost') && p.product_costs ? ` · cost ${rupees(p.product_costs.cost_paise)}` : ''}</p>
          {can(profile, 'edit_price') && (
            <form onSubmit={(e) => setPrice(e, p.id)} className="flex gap-2">
              <input className={box} name="price" inputMode="decimal" placeholder="New price ₹" /><button className={button}>Save</button>
            </form>
          )}
        </div>
      ))}
      {suppliers.map((s) => <p key={s.id}>{s.name}: pending {rupees(s.pending_paise)}</p>)}
    </section>
  );
}
