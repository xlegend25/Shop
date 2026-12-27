import { test } from 'node:test';
import assert from 'node:assert/strict';
import { shareText, waLink } from './invoice.ts';

const inv = { invoice_no: 'INV-000001', total_paise: 228000, items: [{ name: 'Saree', qty: 1, net_paise: 228000 }] };
test('share text has number, item and total', () => assert.match(shareText('My Shop', inv), /INV-000001[\s\S]*Saree x1[\s\S]*Total: ₹2,280/));
test('adds India code to 10 digit mobile', () => assert.match(waLink('9999999999', 'a b'), /wa\.me\/919999999999\?text=a%20b/));
test('invalid mobile lets the user choose', () => assert.match(waLink('12', 'x'), /wa\.me\/\?text=x/));
