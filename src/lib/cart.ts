export type CartLine = { id: string; qty: number; price: number; list: number; stock: number };

export function totals(lines: CartLine[], kind: 'percent' | 'amount', value: number) {
  const subtotal = lines.reduce((n, l) => n + l.list * l.qty, 0);
  const afterItems = lines.reduce((n, l) => n + l.price * l.qty, 0);
  const raw = kind === 'percent' ? Math.round((afterItems * value) / 100) : Math.round(value * 100);
  const billDiscount = Math.min(afterItems, Math.max(0, raw || 0));
  return { subtotal, billDiscount, total: afterItems - billDiscount, discount: subtotal - afterItems + billDiscount };
}
export const clampQty = (qty: number, stock: number) => Math.min(stock, Math.max(1, Math.trunc(qty) || 1));
export const discounted = (list: number, percent: number) => Math.round((list * (100 - Math.min(100, Math.max(0, percent)))) / 100);
