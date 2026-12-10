import { normalizeAlphabetHand, predictLetter } from './alphabetModel.js';
import { normalizedDistance } from './classifier.js';

export const ALPHABET = [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'];
export const isMotionLetter = (letter) => letter === 'J' || letter === 'Z';
export const TAKES_PER_LETTER = 3;
export const MAX_TAKES_PER_LETTER = 12;
export const MOTION_WINDOW = 1100;
const STORAGE_KEY = 'asl-fingerspelling-abc-v1';

export function loadCalibration() {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY)) || {};
  } catch {
    return {};
  }
}

export function saveCalibration(handedness, examples) {
  const profiles = loadCalibration();
  profiles[handedness] = { ...profiles[handedness], ...examples };
  localStorage.setItem(STORAGE_KEY, JSON.stringify(profiles));
}

export function predictCalibratedLetter(hand, examples) {
  if (!examples) return null;
  const vector = normalizeAlphabetHand(hand.landmarks);
  if (!vector) return null;

  const scores = ALPHABET.filter((word) => !isMotionLetter(word)).map((word) => {
    const takes = examples[word];
    if (!Array.isArray(takes) || takes.length < TAKES_PER_LETTER) return { word, distance: Infinity };
    const distances = takes.map((take) => normalizedDistance(vector, take)).sort((a, b) => a - b);
    return { word, distance: distances[0] * 0.7 + distances[1] * 0.3 };
  }).sort((a, b) => a.distance - b.distance);
  const [best, second] = scores;
  if (best.distance > 0.085 || second.distance - best.distance < 0.025) return null;
  return { id: best.word, word: best.word };
}

export function predictFingerspelling(model, hand, profiles, allowOriginal = true) {
  return predictCalibratedLetter(hand, profiles[hand.handedness]) || (allowOriginal && model ? predictLetter(model, hand.landmarks) : null);
}

export function motionSignature(frames, letter) {
  if (frames.length < 8 || frames.at(-1).time - frames[0].time < MOTION_WINDOW * 0.7) return null;
  const tip = letter === 'J' ? 20 : 8;
  const first = frames[0];
  const origin = first.hand.landmarks[tip];
  const wrist = first.hand.landmarks[0];
  const scale = Math.max(...first.hand.landmarks.map(({ x, y, z }) => Math.hypot(x - wrist.x, y - wrist.y, z - wrist.z)));
  if (!Number.isFinite(scale) || scale < 0.001) return null;
  const duration = frames.at(-1).time - first.time;
  let index = 0;
  const path = Array.from({ length: 10 }, (_, step) => {
    const target = first.time + step * duration / 9;
    while (index + 1 < frames.length && frames[index + 1].time <= target) index += 1;
    const next = frames[index + 1] || frames[index];
    const frame = frames[index];
    const ratio = next === frame ? 0 : (target - frame.time) / (next.time - frame.time);
    return ['x', 'y'].map((axis) =>
      (frame.hand.landmarks[tip][axis] + ratio * (next.hand.landmarks[tip][axis] - frame.hand.landmarks[tip][axis]) - origin[axis]) / scale);
  });
  const travel = path.slice(1).reduce((sum, point, i) => sum + Math.hypot(point[0] - path[i][0], point[1] - path[i][1]), 0);
  return travel >= 0.55 ? path.flat() : null;
}

export function predictMotionLetter(frames, examples) {
  if (!examples) return null;
  const scores = ['J', 'Z'].flatMap((word) => {
    if (examples[word]?.length < TAKES_PER_LETTER || !examples[word]) return [];
    const signature = motionSignature(frames, word);
    if (!signature) return [];
    const distances = examples[word].map((take) => normalizedDistance(signature, take)).sort((a, b) => a - b);
    return [{ word, distance: (distances[0] + distances[1]) / 2 }];
  }).sort((a, b) => a.distance - b.distance);
  const [best, second] = scores;
  return best && best.distance < 0.23 && (!second || second.distance - best.distance > 0.07) ? { word: best.word, id: best.word } : null;
}
