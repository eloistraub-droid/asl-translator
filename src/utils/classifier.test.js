import test from 'node:test';
import assert from 'node:assert/strict';
import { classify, classifyMoving, createStabilityTracker, isMovingSign, makeFeature, motionVector, movingActivity, normalizeHand, normalizedDistance } from './classifier.js';
import { normalizeAlphabetHand } from './alphabetModel.js';

const hand = (offsetX = 0, scale = 1) => Array.from({ length: 21 }, (_, index) => ({
  x: offsetX + (index % 5) * 0.025 * scale,
  y: Math.floor(index / 5) * 0.025 * scale,
  z: index * 0.001 * scale,
}));

test('one-hand normalization ignores translation and scale', () => {
  const a = normalizeHand(hand(0.1, 1), 'Right');
  const b = normalizeHand(hand(0.5, 2), 'Right');
  assert.ok(normalizedDistance(a.vector, b.vector) < 1e-10);
  assert.equal(a.vector.length, 63);
});

test('two-hand feature includes relative wrist position and matches only two hands', () => {
  const left = { handedness: 'Left', landmarks: hand(0.1) };
  const right = { handedness: 'Right', landmarks: hand(0.4) };
  const feature = makeFeature([right, left]);
  assert.equal(feature.vector.length, 129);
  assert.equal(feature.handCount, 2);
  assert.equal(classify(makeFeature([right]), [{ id: 'a', word: 'Hello', handCount: 2, samples: [{ vector: feature.vector }] }]), null);
  assert.equal(classify(feature, [{ id: 'a', word: 'Hello', handCount: 2, samples: [{ vector: feature.vector }] }]).word, 'Hello');
});

test('stable sign emits once until no sign is seen', () => {
  const tracker = createStabilityTracker(3);
  const match = { id: 'a', word: 'Help' };
  assert.equal(tracker.update(match), null);
  assert.equal(tracker.update(match), null);
  assert.equal(tracker.update(match), 'Help');
  assert.equal(tracker.update(match), null);
  tracker.update(null);
  tracker.update(match);
  tracker.update(match);
  assert.equal(tracker.update(match), 'Help');
});

test('three nearest examples resist one misleading sample', () => {
  const feature = { handCount: 1, vector: Array(63).fill(0) };
  const sign = (id, values) => ({ id, word: id, handCount: 1, samples: values.map((value) => ({ vector: Array(63).fill(value) })) });
  assert.equal(classify(feature, [sign('one outlier', [0, 1, 1]), sign('consensus', [0.3, 0.3, 0.3])], 1)?.word, 'consensus');
});

test('moving sequence matches the recorded direction and rejects a still hand', () => {
  const frames = (direction) => Array.from({ length: 15 }, (_, index) => ({
    handCount: 1, vector: Array(63).fill(0), anchor: { x: direction * index / 14, y: 0, z: 0 }, scale: 1,
  }));
  const saved = { id: 'move', word: 'Move', handCount: 1, samples: frames(1).map((feature, index, all) => ({ vector: motionVector(feature, all[0]) })) };
  assert.equal(isMovingSign(saved), true);
  assert.ok(movingActivity(frames(1)) > 0.12);
  assert.equal(classifyMoving(frames(1), [saved])?.word, 'Move');
  assert.equal(classifyMoving(frames(-1), [saved]), null);
  assert.equal(classifyMoving(frames(0), [saved]), null);
});

test('alphabet model input normalizes the original hand direction', () => {
  const a = normalizeAlphabetHand(hand(0.1, 1));
  const b = normalizeAlphabetHand(hand(0.5, 2));
  assert.ok(normalizedDistance(a, b) < 1e-10);
  assert.equal(a.length, 63);
});
