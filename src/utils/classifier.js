export const ONE_HAND_LENGTH = 63;
export const TWO_HAND_LENGTH = 129;
export const MATCH_THRESHOLD = 0.16;

const finite = (value) => Number.isFinite(value);

export function normalizeHand(landmarks, handedness) {
  if (!Array.isArray(landmarks) || landmarks.length !== 21) return null;
  if (landmarks.some((point) => !finite(point.x) || !finite(point.y) || !finite(point.z))) return null;

  const wrist = landmarks[0];
  const relative = landmarks.map((point) => [point.x - wrist.x, point.y - wrist.y, point.z - wrist.z]);
  const scale = Math.max(...relative.map(([x, y, z]) => Math.hypot(x, y, z)));
  if (scale < 0.001) return null;

  // Make a single left-hand pose comparable to the same pose made with the right hand.
  const mirror = handedness === 'Left' ? -1 : 1;
  return {
    vector: relative.flatMap(([x, y, z]) => [mirror * x / scale, y / scale, z / scale]),
    wrist,
    scale,
  };
}

export function makeFeature(hands) {
  if (!Array.isArray(hands) || hands.length < 1 || hands.length > 2) return null;
  const normalized = hands.map(({ landmarks, handedness }) => ({
    handedness,
    data: normalizeHand(landmarks, handedness),
  }));
  if (normalized.some((hand) => !hand.data)) return null;

  if (normalized.length === 1) {
    return { handCount: 1, vector: normalized[0].data.vector, anchor: wristPoint(normalized[0].data.wrist), scale: normalized[0].data.scale };
  }

  const left = normalized.find((hand) => hand.handedness === 'Left');
  const right = normalized.find((hand) => hand.handedness === 'Right');
  if (!left || !right) return null;
  const scale = Math.max(left.data.scale, right.data.scale);
  const a = left.data.wrist;
  const b = right.data.wrist;
  return {
    handCount: 2,
    anchor: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, z: (a.z + b.z) / 2 },
    scale,
    vector: [
      ...left.data.vector,
      ...right.data.vector,
      (b.x - a.x) / scale,
      (b.y - a.y) / scale,
      (b.z - a.z) / scale,
    ],
  };
}

function wristPoint(point) {
  return { x: point.x, y: point.y, z: point.z };
}

export function motionVector(feature, origin) {
  if (!feature?.anchor || !origin?.anchor || !origin.scale) return null;
  return [...feature.vector,
    (feature.anchor.x - origin.anchor.x) / origin.scale,
    (feature.anchor.y - origin.anchor.y) / origin.scale,
    (feature.anchor.z - origin.anchor.z) / origin.scale];
}

export function isMovingSign(sign) {
  const length = sign.handCount === 2 ? TWO_HAND_LENGTH : ONE_HAND_LENGTH;
  return Array.isArray(sign.samples) && sign.samples.length > 1 &&
    sign.samples.every((sample) => Array.isArray(sample.vector) && sample.vector.length === length + 3);
}

function frameDistance(a, b) {
  const pose = normalizedDistance(a.slice(0, -3), b.slice(0, -3));
  const motion = Math.hypot(...a.slice(-3).map((value, i) => value - b[b.length - 3 + i]));
  return pose + motion * 0.35;
}

function sequenceActivity(vectors) {
  let activity = 0;
  for (let i = 1; i < vectors.length; i += 1) activity += frameDistance(vectors[i], vectors[i - 1]);
  return activity;
}

export function classifyMoving(features, signs, threshold = 0.23) {
  if (features.length !== 15 || features.some((feature) => !feature || feature.handCount !== features[0].handCount)) return null;
  const live = features.map((feature) => motionVector(feature, features[0]));
  if (live.some((vector) => !vector) || sequenceActivity(live) < 0.2) return null;
  let best = null;
  for (const sign of signs) {
    if (sign.handCount !== features[0].handCount || !isMovingSign(sign) || sign.samples.length !== 15) continue;
    const saved = sign.samples.map((sample) => sample.vector);
    if (sequenceActivity(saved) < 0.2) continue;
    const costs = Array.from({ length: 16 }, () => Array(16).fill(Infinity));
    const steps = Array.from({ length: 16 }, () => Array(16).fill(0));
    costs[0][0] = 0;
    for (let i = 1; i <= 15; i += 1) {
      for (let j = Math.max(1, i - 3); j <= Math.min(15, i + 3); j += 1) {
        const previous = [[i - 1, j], [i, j - 1], [i - 1, j - 1]].sort((a, b) => costs[a[0]][a[1]] - costs[b[0]][b[1]])[0];
        costs[i][j] = frameDistance(live[i - 1], saved[j - 1]) + costs[previous[0]][previous[1]];
        steps[i][j] = steps[previous[0]][previous[1]] + 1;
      }
    }
    const distance = costs[15][15] / steps[15][15];
    if (distance < threshold && (!best || distance < best.distance)) best = { id: sign.id, word: sign.word, distance };
  }
  return best;
}

export function movingActivity(features) {
  if (features.length < 2) return 0;
  const vectors = features.map((feature) => motionVector(feature, features[0]));
  return vectors.some((vector) => !vector) ? 0 : sequenceActivity(vectors);
}

export function normalizedDistance(a, b) {
  if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length || !a.length) return Infinity;
  let sum = 0;
  for (let i = 0; i < a.length; i += 1) {
    if (!finite(a[i]) || !finite(b[i])) return Infinity;
    sum += (a[i] - b[i]) ** 2;
  }
  return Math.sqrt(sum / a.length);
}

export function classify(feature, signs, threshold = MATCH_THRESHOLD) {
  if (!feature) return null;
  let best = null;
  for (const sign of signs) {
    if (sign.handCount !== feature.handCount || !Array.isArray(sign.samples)) continue;
    const distances = sign.samples.map((sample) => normalizedDistance(feature.vector, sample.vector)).filter(Number.isFinite).sort((a, b) => a - b);
    if (!distances.length) continue;
    const distance = distances.slice(0, 3).reduce((sum, value) => sum + value, 0) / Math.min(3, distances.length);
    if (distance < threshold && (!best || distance < best.distance)) best = { id: sign.id, word: sign.word, distance };
  }
  return best;
}

export function createStabilityTracker(requiredFrames = 9) {
  let candidate = null;
  let frames = 0;
  let emitted = null;
  return {
    update(match) {
      const id = match?.id ?? null;
      if (id !== candidate) {
        candidate = id;
        frames = 0;
      }
      frames += 1;
      if (!id) {
        emitted = null;
        return null;
      }
      if (frames >= requiredFrames && emitted !== id) {
        emitted = id;
        return match.word;
      }
      return null;
    },
    reset() {
      candidate = null;
      frames = 0;
      emitted = null;
    },
  };
}
