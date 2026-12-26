import { test } from 'node:test';
import assert from 'node:assert/strict';
import { encode, decode, validMap } from './code.ts';

const map = 'ZFIRSTNOQE';
test('round trip for any whole rupee rate', () => {
  for (const rupee of [450, 1900, 1950, 12500]) assert.deepEqual(decode(encode(3, rupee * 100, map)!, map), { qty: 3, costPaise: rupee * 100 });
});
test('1900', () => assert.equal(encode(3, 190000, map), '3-FEZZ'));
test('repeated letters in map rejected', () => assert.equal(validMap('AAIRSTNOQE'), false));
test('unknown letter rejected', () => assert.equal(decode('3-X', map), null));
test('paise rate not encoded', () => assert.equal(encode(1, 190050, map), null));
