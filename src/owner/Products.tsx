import { useEffect, useState, type FormEvent } from 'react';
import { useAuth } from '../auth/AuthProvider';
import { toPaise, rupees } from '../lib/money';
import { encode, decode, validMap } from '../lib/code';

type Product = { id: string; barcode_no: number; name: string; design_no: string | null; category: string | null; size: string | null;
  color: string | null; photo_path: string | null; qty: number; sell_price_paise: number | null; min_price_paise: number | null;
  product_costs: { cost_paise: number } | null; stock_movements: { delta: number; reason: string }[] };
const box = 'w-full rounded border p-2';
const button = 'rounded bg-black px-4 py-2 text-white';
const text = (d: FormData, k: string) => String(d.get(k) ?? '').trim();

export function Products() {
  const { db } = useAuth();
  const [list, setList] = useState<Product[]>([]);
  const [map, setMap] = useState('');
  const [picked, setPicked] = useState<string[]>([]);
  const [search, setSearch] = useState('');
  const [message, setMessage] = useState('');

  async function load() {
    const { data, error } = await db.from('products').select('*, product_costs(cost_paise), stock_movements(delta, reason)').order('barcode_no');
    if (error) setMessage(error.message); else setList(data as unknown as Product[]);
  }
  useEffect(() => {
    void load();
    db.from('code_settings').select('digit_map').maybeSingle().then(({ data }) => setMap(data?.digit_map ?? ''));
  }, [db]);

  async function done(error: { message: string } | null, ok: string) {
    setMessage(error ? error.message : ok);
    if (!error) await load();
  }
  const form = (action: (d: FormData, f: HTMLFormElement) => unknown) => (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault(); void action(new FormData(e.currentTarget), e.currentTarget);
  };

  const add = form(async (d, f) => {
    const cost = toPaise(text(d, 'cost'));
    const price = text(d, 'price') ? toPaise(text(d, 'price')) : null;
    if (!cost || (text(d, 'price') && !price)) return setMessage('Enter valid amounts.');
    const { data, error } = await db.rpc('add_product', { p_name: text(d, 'name'), p_design: text(d, 'design'),
      p_qty: Number(d.get('qty')), p_cost: cost, p_price: price });
    if (!error) f.reset();
    await done(error, `Added. Barcode ${data}`);
  });
  const update = (p: Product) => form(async (d) => {
    const price = text(d, 'price') ? toPaise(text(d, 'price')) : null;
    if (text(d, 'price') && !price) return setMessage('Enter a valid price.');
    const min = text(d, 'min') ? toPaise(text(d, 'min')) : null;
    let photo_path = p.photo_path;
    const file = d.get('photo') as File;
    if (file.size) {
      photo_path = `${p.id}/${crypto.randomUUID()}`;
      const up = await db.storage.from('bills').upload(photo_path, file);
      if (up.error) return setMessage(up.error.message);
    }
    const { error } = await db.from('products').update({ name: text(d, 'name'), design_no: text(d, 'design_no'),
      category: text(d, 'category'), size: text(d, 'size'), color: text(d, 'color'), sell_price_paise: price, min_price_paise: min, photo_path }).eq('id', p.id);
    await done(error, 'Saved.');
  });
  const markup = form(async (d) => {
    const { data, error } = await db.rpc('bulk_markup', { p_ids: picked, p_percent: Number(d.get('percent')) });
    await done(error, `${data} prices updated.`);
  });
  const saveMap = form(async (d) => {
    const next = text(d, 'map').toUpperCase();
    if (!validMap(next)) return setMessage('Enter 10 different letters, for digits 0 to 9.');
    const { error } = await db.from('code_settings').upsert({ id: 1, digit_map: next });
    if (!error) setMap(next);
    setMessage(error ? error.message : 'Code letters saved.');
  });
  const photo = async (path: string) => {
    const { data } = await db.storage.from('bills').createSignedUrl(path, 300);
    if (data) location.assign(data.signedUrl);
  };
  const code = (p: Product) => {
    const packed = p.stock_movements.find((m) => m.reason === 'purchase' || m.reason === 'opening')?.delta;
    return p.product_costs && packed ? encode(packed, p.product_costs.cost_paise, map) : null;
  };

  const term = search.trim().toUpperCase();
  const found = decode(term, map);
  const shown = list.filter((p) => !term || String(p.barcode_no) === term || p.design_no?.toUpperCase().includes(term) || code(p) === term);

  return (
    <section className="space-y-3">
      <details><summary>Code letters (digits 0–9)</summary>
        <form key={map} onSubmit={saveMap} className="space-y-2"><input className={box} name="map" defaultValue={map} maxLength={10} /><button className={button}>Save</button></form></details>
      <details><summary>Add product</summary>
        <form onSubmit={add} className="space-y-2">
          <input className={box} name="name" placeholder="Name" required />
          <input className={box} name="design" placeholder="Design no." />
          <input className={box} name="qty" type="number" min="0" placeholder="Quantity" required />
          <input className={box} name="cost" inputMode="decimal" placeholder="Purchase price ₹" required />
          <input className={box} name="price" inputMode="decimal" placeholder="Selling price ₹ (optional)" />
          <button className={button}>Add</button>
        </form></details>
      <form onSubmit={markup} className="flex gap-2">
        <input className={box} name="percent" type="number" min="0" step="0.01" placeholder="Markup %" required />
        <button className={button} disabled={!picked.length}>Apply to {picked.length}</button>
      </form>
      <input className={box} placeholder="Barcode, design no. or code" value={search} onChange={(e) => setSearch(e.target.value)} />
      {found && <p>Code means: qty {found.qty}, rate {rupees(found.costPaise)}</p>}
      <p role="status">{message}</p>
      {shown.map((p) => (
        <div key={p.id} className="rounded border p-2">
          <label className="block"><input type="checkbox" checked={picked.includes(p.id)}
            onChange={(e) => setPicked(e.target.checked ? [...picked, p.id] : picked.filter((x) => x !== p.id))} /> <b>{p.barcode_no}</b> {p.name}</label>
          <p>Stock {p.qty} · Cost {p.product_costs ? rupees(p.product_costs.cost_paise) : '—'} · Price {p.sell_price_paise ? rupees(p.sell_price_paise) : 'not set'} · {code(p)}</p>
          {p.photo_path && <button className="underline" onClick={() => photo(p.photo_path!)}>View photo</button>}
          <details><summary>Edit</summary>
            <form key={p.sell_price_paise} onSubmit={update(p)} className="space-y-2">
              {(['name', 'design_no', 'category', 'size', 'color'] as const).map((k) => <input key={k} className={box} name={k} placeholder={k} defaultValue={p[k] ?? ''} required={k === 'name'} />)}
              <input className={box} name="price" inputMode="decimal" placeholder="Selling price ₹" defaultValue={p.sell_price_paise ? p.sell_price_paise / 100 : ''} />
              <input className={box} name="min" inputMode="decimal" placeholder="Minimum price for staff ₹" defaultValue={p.min_price_paise ? p.min_price_paise / 100 : ''} />
              <input className={box} name="photo" type="file" accept="image/*" />
              <button className={button}>Save</button>
            </form></details>
        </div>
      ))}
    </section>
  );
}
