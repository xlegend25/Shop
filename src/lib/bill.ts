export type Line = { id: string; serial: number; design_no: string; name: string; bill_qty: number;
  rate_paise: number; amount_paise: number; actual_qty: number | null; verified: boolean };
export type Totals = { total_qty: number; gst_paise: number; discount_paise: number; round_off_paise: number; total_paise: number };

const paise = (s: string) => Math.round(Number(s.replace(/,/g, '')) * 100);

/** Reads rows shaped "serial name qty rate amount"; other text is ignored and must be typed by hand. */
export function parseBill(text: string): Omit<Line, 'id'>[] {
  return text.split('\n').flatMap((row) => {
    const m = /^\s*(\d+)[.)]?\s+(.+?)\s+(\d+)\s+([\d,]+(?:\.\d{1,2})?)\s+([\d,]+(?:\.\d{1,2})?)\s*$/.exec(row);
    if (!m) return [];
    return [{ serial: +m[1], design_no: '', name: m[2], bill_qty: +m[3], rate_paise: paise(m[4]),
      amount_paise: paise(m[5]), actual_qty: null, verified: false }];
  });
}
export const lineOk = (l: Line) => l.bill_qty * l.rate_paise === l.amount_paise;
export function billErrors(lines: Line[], t: Totals): string[] {
  const out = lines.filter((l) => !lineOk(l)).map((l) => `Row ${l.serial}: quantity × rate ≠ amount`);
  if (!lines.length) out.push('No rows');
  if (lines.reduce((n, l) => n + l.bill_qty, 0) !== t.total_qty) out.push('Total quantity does not match');
  const sum = lines.reduce((n, l) => n + l.amount_paise, 0);
  if (sum - t.discount_paise + t.gst_paise + t.round_off_paise !== t.total_paise) out.push('Grand total does not match');
  return out;
}
export const difference = (l: Line) => (l.actual_qty === null ? null : l.actual_qty - l.bill_qty);
