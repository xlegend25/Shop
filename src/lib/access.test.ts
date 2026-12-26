import { test } from 'node:test';
import assert from 'node:assert/strict';
import { decideAccess, passwordError } from './access.ts';

const owner = { role: 'owner', active: true } as const;
const staff = { role: 'staff', active: true } as const;

test('signed out goes to login', () => assert.equal(decideAccess(false, owner), 'login'));
test('no profile is blocked', () => assert.equal(decideAccess(true, null), 'inactive'));
test('inactive owner is blocked', () => assert.equal(decideAccess(true, { ...owner, active: false }, true), 'inactive'));
test('staff allowed on staff page', () => assert.equal(decideAccess(true, staff), 'allow'));
test('staff blocked from owner page', () => assert.equal(decideAccess(true, staff, true), 'forbidden'));
test('owner allowed on owner page', () => assert.equal(decideAccess(true, owner, true), 'allow'));
test('short password rejected', () => assert.ok(passwordError('1234567')));
test('8 characters accepted', () => assert.equal(passwordError('12345678'), null));
