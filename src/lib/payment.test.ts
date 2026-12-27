import { test } from 'node:test';
import assert from 'node:assert/strict';
import { splitPayments, upiLink } from './payment.ts';

test('mixed payment of 3000', () => assert.equal(splitPayments(300000, { cash: '1000', upi: '1500', credit: '500' }).valid, true));
test('short amount', () => assert.equal(splitPayments(300000, { cash: '1000', upi: '', credit: '' }).remaining, 200000));
test('negative part rejected', () => assert.equal(splitPayments(100, { cash: '2', upi: '-1', credit: '' }).valid, false));
test('UPI link has exact amount', () => assert.match(upiLink('shop@okbank', 'My Shop', 150050)!, /am=1500\.50&cu=INR$/));
test('bad UPI ID', () => assert.equal(upiLink('wrong', '', 100), null));
