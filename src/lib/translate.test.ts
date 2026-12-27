import { test } from 'node:test';
import assert from 'node:assert/strict';
import { translate, words } from '../i18n/translate.ts';

test('Hindi and Gujarati', () => { assert.equal(translate('Total', 'hi'), 'कुल'); assert.equal(translate('New bill', 'gu'), 'નવું બિલ'); });
test('keeps spaces and unknown text', () => { assert.equal(translate(' Total ', 'hi'), ' कुल '); assert.equal(translate('Kurti', 'gu'), 'Kurti'); });
test('every label has both languages', () => assert.ok(Object.values(words).every(([h, g]) => h && g)));
