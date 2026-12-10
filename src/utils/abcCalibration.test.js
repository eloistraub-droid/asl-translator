import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeAlphabetHand } from './alphabetModel.js';
import { motionSignature, predictCalibratedLetter, predictFingerspelling, predictMotionLetter } from './abcCalibration.js';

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

test('training-only mode does not call the original model for an ambiguous pose', () => {
  const ambiguous = { ...examples, C: examples.B };
  assert.equal(predictFingerspelling({}, hand('y'), { Right: ambiguous }, false), null);
});

test('motion training recognizes a learned path and rejects a stationary hand', () => {
  const path = (direction) => Array.from({ length: 23 }, (_, i) => ({
    time: i * 50,
    hand: { landmarks: hand('x').landmarks.map((point) => ({ ...point, y: direction * i })) },
  }));
  const signature = motionSignature(path(1), 'J');
  assert.equal(signature.length, 20);
  const training = { J: [signature, signature, signature] };
  assert.equal(predictMotionLetter(path(1), training)?.word, 'J');
  assert.equal(predictMotionLetter(path(0), training), null);
  assert.equal(predictMotionLetter(path(-1), training), null);
});
