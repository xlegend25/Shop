import { test } from 'node:test';
import assert from 'node:assert/strict';
import { totals, clampQty, discounted } from './cart.ts';

const lines = [{ id: 'a', qty: 2, price: 100000, list: 100000, stock: 5 }, { id: 'b', qty: 1, price: 90000, list: 100000, stock: 1 }];
test('item discount only', () => assert.deepEqual(totals(lines, 'amount', 0), { subtotal: 300000, billDiscount: 0, total: 290000, discount: 10000 }));
test('bill percent', () => assert.equal(totals(lines, 'percent', 10).total, 261000));
test('bill fixed amount', () => assert.equal(totals(lines, 'amount', 500).total, 240000));
test('discount never makes total negative', () => assert.equal(totals(lines, 'amount', 999999).total, 0));
test('quantity stays within stock', () => { assert.equal(clampQty(9, 5), 5); assert.equal(clampQty(0, 5), 1); });
test('selected item percent', () => assert.equal(discounted(228000, 10), 205200));
