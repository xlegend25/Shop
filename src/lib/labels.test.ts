import { test } from 'node:test';
import assert from 'node:assert/strict';
import { findItems, expandLabels } from './labels.ts';

const base = { name: 'Kurti', qty: 3, design_no: 'D7', sell_price_paise: 228000 };
const items = [{ ...base, id: 'a', barcode_no: 10001 }, { ...base, id: 'b', barcode_no: 10002 }, { ...base, id: 'c', barcode_no: 10003, design_no: '10001', sell_price_paise: null }];

test('scan finds the exact barcode first', () => assert.deepEqual(findItems(items, '10001').map((i) => i.id), ['a']));
test('manual design search returns every match', () => assert.equal(findItems(items, 'd7').length, 2));
test('unknown gives nothing', () => assert.equal(findItems(items, '99999').length, 0));
test('copies are expanded and unpriced skipped', () => assert.equal(expandLabels(items, { a: 3, b: 0, c: 5 }).length, 3));
