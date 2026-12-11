import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeAlphabetHand } from './alphabetModel.js';
import { makePracticeRound, motionSignature, predictCalibratedLetter, predictFingerspelling, predictMotionLetter, summarizeStillTake } from './abcCalibration.js';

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

test('practice rounds preserve prior counts and stop at the example limit', () => {
  assert.deepEqual(makePracticeRound({ A: Array(29), B: Array(30) }, ['A', 'B', 'C']), [
    { letter: 'A', start: 29, target: 30 }, { letter: 'C', start: 0, target: 3 },
  ]);
});

test('steady capture keeps the typical frame and rejects a pose change', () => {
  const burst = (axes) => [...axes].map((axis) => ({ hand: hand(axis) }));
  assert.deepEqual(summarizeStillTake(burst('xxxxy')), examples.A[0]);
  assert.equal(summarizeStillTake(burst('xxyy')), null);
});

test('a close example can supply the letter for the trained hand', () => {
  assert.equal(predictFingerspelling(null, hand('y'), { Right: examples })?.word, 'B');
});

test('matching falls back when the examples do not distinguish two letters', () => {
  assert.equal(predictCalibratedLetter(hand('y'), { ...examples, C: examples.B }), null);
});

test('similar-letter training uses a consistent thumb difference between D and L', () => {
  const pose = (thumb) => {
    const example = hand('x');
    example.landmarks[4].y = thumb;
    return example;
  };
  const samples = (values) => values.map((thumb) => normalizeAlphabetHand(pose(thumb).landmarks));
  const pair = { D: samples([0, 0.1, -0.1]), L: samples([2, 2.1, 1.9]) };
  assert.equal(predictCalibratedLetter(pose(0), pair)?.word, 'D');
  assert.equal(predictCalibratedLetter(pose(2), pair)?.word, 'L');
  assert.equal(predictCalibratedLetter(pose(1), pair), null);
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
  const interrupted = path(1).filter(({ time }) => time <= 350 || time >= 700);
  assert.equal(motionSignature(interrupted, 'J'), null);
});
