import test from 'node:test';
import assert from 'node:assert/strict';
import { classify, createStabilityTracker, makeFeature, normalizeHand, normalizedDistance } from './classifier.js';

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
