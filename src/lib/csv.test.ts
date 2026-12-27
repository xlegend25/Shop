import { test } from 'node:test';
import assert from 'node:assert/strict';
import { toCsv, cell } from './csv.ts';

test('paise shown as rupees', () => assert.equal(cell('net_paise', 228050), '2280.50'));
test('negative money stays a number', () => assert.equal(cell('net_paise', -100), '-1.00'));
test('formula text is neutralised', () => assert.equal(cell('name', '=1+1'), "'=1+1"));
test('quotes and headings', () => assert.equal(toCsv([{ name: 'A "b"', net_paise: 100 }]), '"name","net ₹"\r\n"A ""b""","1.00"'));
test('no rows', () => assert.equal(toCsv([]), ''));
