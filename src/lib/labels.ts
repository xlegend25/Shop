export type Item = { id: string; barcode_no: number; design_no: string | null; name: string; qty: number; sell_price_paise: number | null };

/** A scanner types the barcode number; digits match exactly, other text matches design numbers. */
export function findItems<T extends Item>(items: T[], term: string): T[] {
  const t = term.trim().toUpperCase();
  if (!t) return items;
  const exact = items.filter((i) => String(i.barcode_no) === t);
  return exact.length ? exact : items.filter((i) => i.design_no?.toUpperCase() === t);
}

/** One entry per printed label. Products without a selling price are skipped. */
export function expandLabels<T extends Item>(items: T[], copies: Record<string, number>): T[] {
  return items.flatMap((i) => {
    const n = Math.min(500, Math.max(0, Math.trunc(copies[i.id] ?? 0)));
    return i.sell_price_paise ? Array.from({ length: n }, () => i) : [];
  });
}
