import { test } from 'node:test';
import assert from 'node:assert/strict';
import { returnValue } from './refund.ts';

test('discounted item refunds paid price', () => assert.equal(returnValue(180000, 1, 0, 1), 180000));
test('partial returns add up exactly', () => assert.equal([0, 1, 2].reduce((n, done) => n + returnValue(100000, 3, done, 1), 0), 100000));
