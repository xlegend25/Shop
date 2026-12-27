import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useAuth } from '../auth/AuthProvider';
import { rupees } from '../lib/money';
import { shareText, waLink } from '../lib/invoice';
import { can } from '../lib/access';

type Shop = { shop_name: string; address: string; phone: string; logo: string };
type Sale = { invoice_no: string; created_at: string; subtotal_paise: number; discount_paise: number; total_paise: number;
  sale_items: { id: string; qty: number; list_price_paise: number; net_paise: number; products: { name: string; design_no: string | null } }[];
  payments: { method: string; amount_paise: number }[] };

export function Invoices() {
  const { db } = useAuth();
  const [list, setList] = useState<{ invoice_no: string; total_paise: number }[]>([]);
  useEffect(() => {
    db.from('sales').select('invoice_no, total_paise').order('created_at', { ascending: false }).limit(50)
      .then(({ data }) => setList(data ?? []));
  }, [db]);
  return (
    <ul className="divide-y">{list.length ? list.map((s) => (
      <li key={s.invoice_no}><Link className="block py-3 underline" to={`/invoices/${s.invoice_no}`}>{s.invoice_no} · {rupees(s.total_paise)}</Link></li>
    )) : <li>No bills to show.</li>}</ul>
  );
}

export function Invoice() {
  const { db, profile } = useAuth();
  const { no } = useParams();
  const [sale, setSale] = useState<Sale>();
  const [shop, setShop] = useState<Shop>();
  const [layout, setLayout] = useState<'a4' | 'thermal'>('thermal');
  const [mobile, setMobile] = useState('');
  const [message, setMessage] = useState('Loading…');
  useEffect(() => {
    db.from('sales').select('*, sale_items(id, qty, list_price_paise, net_paise, products(name, design_no)), payments(method, amount_paise)')
      .eq('invoice_no', no).single().then(({ data, error }) => { if (error) setMessage(error.message); else setSale(data as unknown as Sale); });
    db.from('shop_rules').select('shop_name, address, phone, logo').single().then(({ data }) => setShop(data as Shop));
  }, [db, no]);
  if (!sale || !shop) return <p>{message}</p>;
  const text = shareText(shop.shop_name, { invoice_no: sale.invoice_no, total_paise: sale.total_paise,
    items: sale.sale_items.map((i) => ({ name: i.products.name, qty: i.qty, net_paise: i.net_paise })) });
  return (
    <section className="space-y-3">
      <style>{layout === 'a4' ? '@page { size: A4; margin: 12mm; }' : '@page { size: 80mm auto; margin: 3mm; }'}</style>
      <div className="no-print flex flex-wrap gap-2">
        <select className="rounded border p-2" value={layout} onChange={(e) => setLayout(e.target.value as 'a4' | 'thermal')}>
          <option value="thermal">Thermal 80 mm</option><option value="a4">A4</option></select>
        {can(profile, 'print') && <button className="rounded bg-black px-4 py-2 text-white" onClick={() => window.print()}>Print / save PDF</button>}
        <input className="rounded border p-2" inputMode="numeric" maxLength={10} placeholder="Customer mobile" value={mobile} onChange={(e) => setMobile(e.target.value)} />
        <a className="rounded border p-2" href={waLink(mobile, text)} target="_blank" rel="noreferrer">Share on WhatsApp</a>
      </div>
      <div className={layout === 'a4' ? 'w-full text-base' : 'mx-auto w-[72mm] text-xs'}>
        <header className="text-center">
          {shop.logo && <img className="mx-auto max-h-20" src={shop.logo} alt="" />}
          <h2 className="text-lg font-bold">{shop.shop_name}</h2><p>{shop.address}</p><p>{shop.phone}</p>
        </header>
        <p className="my-2">{sale.invoice_no} · {new Date(sale.created_at).toLocaleString('en-IN')}</p>
        <table className="w-full">
          <thead><tr className="border-y"><th className="text-left">Item</th><th>Qty</th><th className="text-right">Price</th><th className="text-right">Amount</th></tr></thead>
          <tbody>{sale.sale_items.map((i) => (
            <tr key={i.id}><td>{i.products.design_no} {i.products.name}</td><td className="text-center">{i.qty}</td>
              <td className="text-right">{rupees(i.list_price_paise)}</td><td className="text-right">{rupees(i.net_paise)}</td></tr>
          ))}</tbody>
        </table>
        <div className="mt-2 border-t text-right">
          <p>Subtotal {rupees(sale.subtotal_paise)}</p><p>Discount {rupees(sale.discount_paise)}</p>
          <p className="text-lg font-bold">Total {rupees(sale.total_paise)}</p>
          {sale.payments.map((p) => <p key={p.method}>{p.method.toUpperCase()} {rupees(p.amount_paise)}</p>)}
        </div>
      </div>
    </section>
  );
}
