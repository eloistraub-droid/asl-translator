import test from 'node:test';
import assert from 'node:assert/strict';
import { polishEnglish } from './grammarPolisher.js';

test('polishes the documented ASL gloss examples', () => {
  assert.equal(polishEnglish(['STORE', 'I', 'GO', 'TOMORROW']), 'I am going to the store tomorrow.');
  assert.equal(polishEnglish(['NAME', 'YOU', 'WHAT']), 'What is your name?');
});

test('empty input stays empty', () => assert.equal(polishEnglish([]), ''));
