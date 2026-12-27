export type Pending = { txn: string; user: string; at: string; total: number; method: 'cash' | 'upi';
  items: { id: string; qty: number; price: number }[]; error?: string };

/** Sends pending sales one at a time. A sale leaves the queue only after the server confirms it. */
export async function syncQueue(queue: Pending[], send: (p: Pending) => Promise<string | null>,
  remove: (txn: string) => Promise<void>, keep: (p: Pending) => Promise<void>) {
  let sent = 0;
  for (const sale of queue) {
    try {
      const error = await send(sale);
      if (error) await keep({ ...sale, error });
      else { await remove(sale.txn); sent++; }
    } catch { break; } // connection lost: try again later, same transaction id
  }
  return sent;
}
export const reserved = (queue: Pending[], id: string) =>
  queue.reduce((n, s) => n + s.items.reduce((m, i) => m + (i.id === id ? i.qty : 0), 0), 0);
