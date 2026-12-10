import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeAlphabetHand } from './alphabetModel.js';
import { predictCalibratedLetter, predictFingerspelling } from './abcCalibration.js';

const hand = (axis, handedness = 'Right') => ({
  handedness,
  landmarks: Array.from({ length: 21 }, (_, i) => ({
    x: axis === 'x' ? i : 0,
    y: axis === 'y' ? i : 0,
    z: axis === 'z' ? i : 0,
  })),
});
const examples = Object.fromEntries(['A', 'B', 'C'].map((letter, i) => [
  letter, Array.from({ length: 3 }, () => normalizeAlphabetHand(hand('xyz'[i]).landmarks)),
]));

test('a close example can supply the letter for the trained hand', () => {
  assert.equal(predictFingerspelling(null, hand('y'), { Right: examples })?.word, 'B');
});

test('matching falls back when the examples do not distinguish two letters', () => {
  assert.equal(predictCalibratedLetter(hand('y'), { ...examples, C: examples.B }), null);
});
