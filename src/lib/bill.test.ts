import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseBill, billErrors, difference } from './bill.ts';

const lines = parseBill('SHOP BILL\n1 Kurti set 3 1,900 5,700\n2) Saree 2 450.50 901').map((l, i) => ({ ...l, id: String(i) }));
const totals = { total_qty: 5, gst_paise: 0, discount_paise: 100, round_off_paise: 0, total_paise: 660000 };

test('parses rows and skips headings', () => { assert.equal(lines.length, 2); assert.equal(lines[0].rate_paise, 190000); });
test('correct bill', () => assert.deepEqual(billErrors(lines, totals), []));
test('wrong quantity', () => assert.equal(billErrors([{ ...lines[0], bill_qty: 4 }, lines[1]], totals).length, 2));
test('wrong rate', () => assert.match(billErrors([{ ...lines[0], rate_paise: 1 }, lines[1]], totals)[0], /Row 1/));
test('wrong total', () => assert.equal(billErrors(lines, { ...totals, total_paise: 1 }).length, 1));
test('unreadable text gives no rows', () => assert.deepEqual(parseBill('~~ ##'), []));
test('missing and extra stock', () => {
  assert.equal(difference({ ...lines[0], actual_qty: 2 }), -1);
  assert.equal(difference({ ...lines[0], actual_qty: 4 }), 1);
  assert.equal(difference(lines[0]), null);
});
