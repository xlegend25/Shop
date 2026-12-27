import { rupees } from './money.ts';

export type InvoiceData = { invoice_no: string; total_paise: number; items: { name: string; qty: number; net_paise: number }[] };

export const shareText = (shop: string, inv: InvoiceData) =>
  [shop || 'Shop', `Bill ${inv.invoice_no}`, ...inv.items.map((i) => `${i.name} x${i.qty}: ${rupees(i.net_paise)}`), `Total: ${rupees(inv.total_paise)}`].join('\n');

/** Opens WhatsApp with the text filled in; the user presses send. */
export function waLink(mobile: string, text: string) {
  const number = /^\d{10}$/.test(mobile) ? `91${mobile}` : '';
  return `https://wa.me/${number}?text=${encodeURIComponent(text)}`;
}
