export type ReportRow = Record<string, string | number | null>;
export const heading = (key: string) => key.replace(/_paise$/, ' ₹').replace(/_/g, ' ');

export function cell(key: string, value: string | number | null): string {
  if (value === null) return '';
  if (key.endsWith('_paise')) return (Number(value) / 100).toFixed(2);
  const text = String(value);
  // stop spreadsheet programs from treating typed text as a formula
  return typeof value === 'string' && /^[=+\-@]/.test(text) ? `'${text}` : text;
}
export function toCsv(rows: ReportRow[]): string {
  if (!rows.length) return '';
  const keys = Object.keys(rows[0]);
  const quote = (s: string) => `"${s.replace(/"/g, '""')}"`;
  return [keys.map((k) => quote(heading(k))), ...rows.map((r) => keys.map((k) => quote(cell(k, r[k]))))].map((l) => l.join(',')).join('\r\n');
}
