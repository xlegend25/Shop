import { useEffect, useRef, useState } from 'react';
import JsBarcode from 'jsbarcode';
import { useAuth } from '../auth/AuthProvider';
import { findItems, expandLabels, type Item } from '../lib/labels';
import { rupees } from '../lib/money';

function Label({ item }: { item: Item }) {
  const svg = useRef<SVGSVGElement>(null);
  useEffect(() => {
    JsBarcode(svg.current!, String(item.barcode_no), { format: 'CODE128', displayValue: false, height: 40, width: 2, margin: 10 });
  }, [item.barcode_no]);
  return (
    <div className="label">
      <svg ref={svg} />
      <div>{item.barcode_no}</div>
      <div>{item.design_no} · <b>{rupees(item.sell_price_paise!)}</b></div>
    </div>
  );
}

export function Labels() {
  const { db } = useAuth();
  const [items, setItems] = useState<Item[]>([]);
  const [copies, setCopies] = useState<Record<string, number>>({});
  const [term, setTerm] = useState('');
  const [message, setMessage] = useState('');
  useEffect(() => {
    db.from('products').select('id, barcode_no, design_no, name, qty, sell_price_paise').order('barcode_no')
      .then(({ data, error }) => { if (error) setMessage(error.message); else setItems(data as Item[]); });
  }, [db]);
  const labels = expandLabels(items, copies);
  return (
    <section className="space-y-3">
      <style>{'@page { size: 50mm 25mm; margin: 0; }'}</style>
      <div className="no-print space-y-3">
        <input className="w-full rounded border p-2" autoFocus placeholder="Scan or type barcode / design no." value={term}
          onChange={(e) => setTerm(e.target.value)} onFocus={(e) => e.target.select()}
          onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.select(); }} />
        <p role="status">{message}</p>
        {findItems(items, term).map((i) => (
          <label key={i.id} className="flex items-center justify-between gap-2 border-b py-1">
            <span>{i.barcode_no} · {i.design_no} {i.name} · {i.sell_price_paise ? rupees(i.sell_price_paise) : 'set price first'}</span>
            <input className="w-20 rounded border p-1" type="number" min="0" max="500" disabled={!i.sell_price_paise}
              value={copies[i.id] ?? 0} onChange={(e) => setCopies({ ...copies, [i.id]: Number(e.target.value) })} />
          </label>
        ))}
        <button className="rounded bg-black px-4 py-3 text-white disabled:opacity-50" disabled={!labels.length} onClick={() => window.print()}>
          Print / save PDF ({labels.length})
        </button>
      </div>
      <div>{labels.map((item, n) => <Label key={`${item.id}-${n}`} item={item} />)}</div>
    </section>
  );
}
