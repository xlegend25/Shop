import { test } from 'node:test';
import assert from 'node:assert/strict';
import { toPaise, rupees } from './money.ts';

test('whole and decimal amounts', () => {
  assert.equal(toPaise('1900'), 190000);
  assert.equal(toPaise('1,900.5'), 190050);
  assert.equal(toPaise('0.29'), 29);
});
test('invalid amounts rejected', () => {
  for (const bad of ['', '0', '-5', '12.345', 'abc', '1e3']) assert.equal(toPaise(bad), null, bad);
});
test('Indian number format', () => assert.match(rupees(12345600), /1,23,456/));
