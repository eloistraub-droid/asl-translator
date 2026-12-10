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
    return { handCount: 1, vector: normalized[0].data.vector };
  }

  const left = normalized.find((hand) => hand.handedness === 'Left');
  const right = normalized.find((hand) => hand.handedness === 'Right');
  if (!left || !right) return null;
  const scale = Math.max(left.data.scale, right.data.scale);
  const a = left.data.wrist;
  const b = right.data.wrist;
  return {
    handCount: 2,
    vector: [
      ...left.data.vector,
      ...right.data.vector,
      (b.x - a.x) / scale,
      (b.y - a.y) / scale,
      (b.z - a.z) / scale,
    ],
  };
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
    for (const sample of sign.samples) {
      const distance = normalizedDistance(feature.vector, sample.vector);
      if (distance < threshold && (!best || distance < best.distance)) {
        best = { id: sign.id, word: sign.word, distance };
      }
    }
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
