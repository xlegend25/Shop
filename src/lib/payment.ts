export type Split = { cash: string; upi: string; credit: string };

export function splitPayments(total: number, split: Split) {
  const payments = (['cash', 'upi', 'credit'] as const)
    .map((method) => ({ method, amount: Math.round(Number(split[method] || 0) * 100) }))
    .filter((p) => p.amount !== 0);
  const sum = payments.reduce((n, p) => n + p.amount, 0);
  const valid = total > 0 && sum === total && payments.every((p) => p.amount > 0);
  return { payments, remaining: total - sum, valid };
}
export function upiLink(id: string, name: string, paise: number): string | null {
  if (!/^[\w.-]{2,}@[a-zA-Z]{2,}$/.test(id) || !(paise > 0)) return null;
  return `upi://pay?pa=${encodeURIComponent(id)}&pn=${encodeURIComponent(name || 'Shop')}&am=${(paise / 100).toFixed(2)}&cu=INR`;
}
