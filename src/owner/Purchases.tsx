import { useEffect, useState, type FormEvent } from 'react';
import { useAuth } from '../auth/AuthProvider';
import { parseBill, billErrors, lineOk, difference, type Line, type Totals } from '../lib/bill';
import { readBill } from '../lib/ocr';

type Purchase = Totals & { id: string; invoice_no: string; file_path: string };
const box = 'w-full rounded border p-2';
const button = 'rounded bg-black px-4 py-3 text-white disabled:opacity-50';
const totalFields = [['total_qty', 'Total qty', 1], ['discount_paise', 'Discount ₹', 100], ['gst_paise', 'GST ₹', 100],
  ['round_off_paise', 'Round-off ₹', 100], ['total_paise', 'Grand total ₹', 100]] as const;

export function Purchases() {
  const { db } = useAuth();
  const [suppliers, setSuppliers] = useState<{ id: string; name: string }[]>([]);
  const [drafts, setDrafts] = useState<Purchase[]>([]);
  const [bill, setBill] = useState<Purchase>();
  const [lines, setLines] = useState<Line[]>([]);
  const [rate, setRate] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  const loadDrafts = () => db.from('purchases').select('*').eq('status', 'draft')
    .then(({ data }) => setDrafts((data ?? []) as Purchase[]));
  useEffect(() => {
    db.from('suppliers').select('id, name').then(({ data }) => setSuppliers(data ?? []));
    void loadDrafts();
  }, [db]);

  async function run(task: () => Promise<string>) {
    setBusy(true); setMessage('Please wait…');
    try { setMessage(await task()); } catch (e) { setMessage((e as { message: string }).message); }
    setBusy(false);
  }
  const check = <T extends { error: unknown }>(r: T) => { if (r.error) throw r.error; return r; };

  function upload(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const d = new FormData(e.currentTarget);
    const file = d.get('file') as File;
    void run(async () => {
      const digest = await crypto.subtle.digest('SHA-256', await file.arrayBuffer());
      const hash = Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
      const dup = check(await db.from('purchases').select('id').eq('file_hash', hash));
      if (dup.data?.length) return 'This bill file was already uploaded.';
      const path = `${crypto.randomUUID()}-${hash.slice(0, 8)}.${file.name.split('.').pop()}`;
      check(await db.storage.from('bills').upload(path, file));
      const { data } = check(await db.from('purchases').insert({ supplier_id: d.get('supplier'),
        invoice_no: String(d.get('invoice')).trim(), file_path: path, file_hash: hash }).select().single());
      setBill(data as Purchase); setLines([]);
      await loadDrafts();
      let text = '';
      try { text = await readBill(file); } catch { return 'Bill saved, but it could not be read. Add rows by hand.'; }
      setLines(parseBill(text).map((l) => ({ ...l, id: crypto.randomUUID() })));
      return 'Check every row against the bill. OCR can make mistakes.';
    });
  }
  const open = (p: Purchase) => run(async () => {
    const { data } = check(await db.from('purchase_lines').select('*').eq('purchase_id', p.id).order('serial'));
    setBill(p); setLines(data as Line[]); return '';
  });
  const view = () => run(async () => {
    const { data, error } = await db.storage.from('bills').createSignedUrl(bill!.file_path, 300);
    if (error) throw error;
    location.assign(data.signedUrl); return '';
  });
  async function save() {
    const { id, total_qty, gst_paise, discount_paise, round_off_paise, total_paise } = bill!;
    check(await db.from('purchases').update({ total_qty, gst_paise, discount_paise, round_off_paise, total_paise }).eq('id', id));
    if (lines.length) check(await db.from('purchase_lines').upsert(lines.map((l) => ({ ...l, purchase_id: id }))));
  }
  const approve = () => run(async () => {
    await save();
    check(await db.rpc('approve_purchase', { p_id: bill!.id }));
    setBill(undefined); await loadDrafts();
    return 'Approved. Stock and supplier dues updated.';
  });
  const edit = (id: string, change: Partial<Line>) => setLines((all) => all.map((l) => (l.id === id ? { ...l, ...change } : l)));
  const remove = (id: string) => run(async () => {
    check(await db.from('purchase_lines').delete().eq('id', id));
    setLines((all) => all.filter((l) => l.id !== id)); return '';
  });

  if (!bill) return (
    <section className="space-y-3">
      <form onSubmit={upload} className="space-y-2">
        <select className={box} name="supplier" required><option value="">Supplier</option>
          {suppliers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select>
        <input className={box} name="invoice" placeholder="Bill number" required />
        <input className={box} name="file" type="file" accept="image/jpeg,image/png,application/pdf" required />
        <button className={button} disabled={busy}>Upload and read</button>
      </form>
      <p role="status">{message}</p>
      {drafts.map((p) => <button key={p.id} className="block underline" onClick={() => open(p)}>Unfinished bill {p.invoice_no}</button>)}
    </section>
  );

  const errors = billErrors(lines, bill);
  const ready = !errors.length && lines.every((l) => l.verified && l.actual_qty !== null);
  return (
    <section className="space-y-3">
      <button className="underline" onClick={view}>View original bill</button>
      <input className={box} inputMode="decimal" placeholder="Find by rate ₹" value={rate} onChange={(e) => setRate(e.target.value)} />
      {lines.filter((l) => !rate || l.rate_paise === Math.round(Number(rate) * 100)).map((l) => (
        <fieldset key={l.id} className={`space-y-1 rounded border p-2 ${lineOk(l) ? '' : 'border-red-600 bg-red-50 text-red-800'}`}>
          <legend>Row {l.serial}</legend>
          <input className={box} aria-label="Name" placeholder="Name" value={l.name} onChange={(e) => edit(l.id, { name: e.target.value, verified: false })} />
          <input className={box} placeholder="Design no." value={l.design_no ?? ''} onChange={(e) => edit(l.id, { design_no: e.target.value })} />
          {([['bill_qty', 'Bill qty', 1], ['rate_paise', 'Rate ₹', 100], ['amount_paise', 'Amount ₹', 100]] as const).map(([k, label, f]) => (
            <label key={k} className="block">{label}<input className={box} type="number" min="0" value={l[k] / f}
              onChange={(e) => edit(l.id, { [k]: Math.round(Number(e.target.value) * f), verified: false })} /></label>))}
          <label className="block">Actual qty<input className={box} type="number" min="0" value={l.actual_qty ?? ''}
            onChange={(e) => edit(l.id, { actual_qty: e.target.value === '' ? null : Math.trunc(Number(e.target.value)), verified: false })} /></label>
          <p>Difference: {difference(l) ?? '—'}</p>
          <label><input type="checkbox" checked={l.verified} disabled={l.actual_qty === null} onChange={(e) => edit(l.id, { verified: e.target.checked })} /> Verified</label>
          <button className="ml-4 underline" onClick={() => remove(l.id)}>Remove</button>
        </fieldset>
      ))}
      <button className="underline" onClick={() => setLines([...lines, { id: crypto.randomUUID(), serial: Math.max(0, ...lines.map((l) => l.serial)) + 1,
        design_no: '', name: '', bill_qty: 0, rate_paise: 0, amount_paise: 0, actual_qty: null, verified: false }])}>+ Add row</button>
      {totalFields.map(([k, label, f]) => (
        <label key={k} className="block">{label}<input className={box} type="number" step="0.01" value={bill[k] / f}
          onChange={(e) => setBill({ ...bill, [k]: Math.round(Number(e.target.value) * f) })} /></label>))}
      <ul className="text-red-700">{errors.map((x) => <li key={x}>{x}</li>)}</ul>
      <p role="status">{message}</p>
      <button className={button} disabled={busy} onClick={() => run(async () => { await save(); await loadDrafts(); return 'Draft saved.'; })}>Save draft</button>{' '}
      <button className={button} disabled={busy || !ready} onClick={approve}>Approve stock</button>{' '}
      <button className="underline" onClick={() => { setBill(undefined); setMessage(''); }}>Back</button>
    </section>
  );
}
