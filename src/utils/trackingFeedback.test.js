import test from 'node:test';
import assert from 'node:assert/strict';
import { describeHandTracking } from './trackingFeedback.js';

const hand = (x, width) => ({
  handedness: 'Right',
  landmarks: [{ x, y: 0.4 }, { x: x + width, y: 0.45 }],
});

test('tracking feedback distinguishes an interruption from a hand that was never seen', () => {
  assert.match(describeHandTracking([], 1), /interrupted/);
  assert.match(describeHandTracking([], 0), /can’t see/);
});

test('tracking feedback distinguishes the camera edge, small hands, and wrong signing hand', () => {
  assert.match(describeHandTracking([hand(0.85, 0.13)], 1), /camera edge/);
  assert.match(describeHandTracking([hand(0.4, 0.05)], 1), /looks small/);
  assert.match(describeHandTracking([hand(0.4, 0.15)], 1, 1, 'Left'), /sees your right/);
  assert.equal(describeHandTracking([hand(0.4, 0.15)], 1, 1, 'Right'), 'One hand detected.');
});
