import { test } from 'node:test';
import assert from 'node:assert/strict';
import { syncQueue, reserved, type Pending } from '../offline/queue.ts';

const sale = (txn: string): Pending => ({ txn, user: 'u', at: '', total: 100, method: 'cash', items: [{ id: 'p', qty: 2, price: 50 }] });
const run = async (send: (p: Pending) => Promise<string | null>) => {
  const removed: string[] = [], kept: Pending[] = [];
  const sent = await syncQueue([sale('a'), sale('b')], send, async (t) => { removed.push(t); }, async (p) => { kept.push(p); });
  return { sent, removed, kept };
};
test('confirmed sales leave the queue', async () => assert.deepEqual((await run(async () => null)).removed, ['a', 'b']));
test('rejected sale stays with its reason', async () => assert.equal((await run(async (p) => (p.txn === 'a' ? 'no' : null))).kept[0].error, 'no'));
test('lost connection removes nothing', async () => assert.equal((await run(async () => { throw new Error('offline'); })).removed.length, 0));
test('pending sales reserve stock', () => assert.equal(reserved([sale('a'), sale('b')], 'p'), 4));
