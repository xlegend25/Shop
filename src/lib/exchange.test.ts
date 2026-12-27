import { test } from 'node:test';
import assert from 'node:assert/strict';
import { exchangeDifference } from './exchange.ts';

test('higher price', () => assert.deepEqual(exchangeDifference(200000, 250000), { pay: 50000, surplus: 0 }));
test('lower price', () => assert.deepEqual(exchangeDifference(200000, 150000), { pay: 0, surplus: 50000 }));
test('equal price', () => assert.deepEqual(exchangeDifference(200000, 200000), { pay: 0, surplus: 0 }));
