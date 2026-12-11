import { normalizeAlphabetHand, predictLetter } from './alphabetModel.js';
import { normalizedDistance } from './classifier.js';

export const ALPHABET = [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'];
export const CONFUSION_GROUPS = [['D', 'L'], ['H', 'C'], ['P', 'Q', 'N'], ['T', 'M']];
export const isMotionLetter = (letter) => letter === 'J' || letter === 'Z';
export const TAKES_PER_LETTER = 3;
export const MAX_TAKES_PER_LETTER = 30;
export const PRACTICE_TAKES = 3;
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

export function summarizeStillTake(frames) {
  const poses = frames.map(({ hand }) => normalizeAlphabetHand(hand.landmarks)).filter(Boolean);
  if (poses.length < 4) return null;
  // Use a real pose near the center of the burst and tolerate a few noisy frames.
  const ranked = poses.map((pose) => {
    const distances = poses.map((other) => normalizedDistance(pose, other)).sort((a, b) => a - b);
    return { pose, spread: distances[Math.floor(poses.length * 0.75)] };
  }).sort((a, b) => a.spread - b.spread);
  return ranked[0].spread <= 0.065 ? ranked[0].pose : null;
}

export function makePracticeRound(examples, letters = ALPHABET) {
  return letters.flatMap((letter) => {
    const count = examples[letter]?.length || 0;
    const remaining = Math.max(0, Math.min(PRACTICE_TAKES, MAX_TAKES_PER_LETTER - count));
    return remaining ? [{ letter, target: count + remaining, start: count }] : [];
  });
}

const fingerTips = [4, 8, 12, 16, 20];
const pairModels = new WeakMap();

function handShape(vector) {
  const gaps = fingerTips.flatMap((tip, index) => fingerTips.slice(index + 1).map((other) =>
    Math.hypot(...[0, 1, 2].map((axis) => vector[tip * 3 + axis] - vector[other * 3 + axis]))));
  return [...vector, ...gaps];
}

function profileStats(takes) {
  const shapes = takes.map(handShape);
  return shapes[0].map((_, index) => {
    const values = shapes.map((shape) => shape[index]);
    const mean = values.reduce((sum, value) => sum + value, 0) / values.length;
    const variance = values.reduce((sum, value) => sum + (value - mean) ** 2, 0) / values.length;
    return { mean, variance };
  });
}

function getPairModels(examples) {
  if (pairModels.has(examples)) return pairModels.get(examples);
  const models = CONFUSION_GROUPS.flatMap((group) => {
    const letters = group.filter((word) => examples[word]?.length >= TAKES_PER_LETTER);
    const stats = Object.fromEntries(letters.map((word) => [word, profileStats(examples[word])]));
    return letters.flatMap((first, i) => letters.slice(i + 1).map((second) => {
      const features = stats[first].map((a, index) => {
        const b = stats[second][index];
        const scale = Math.sqrt(a.variance + b.variance + 0.03 ** 2);
        return { index, a: a.mean, b: b.mean, scale, separation: Math.abs(a.mean - b.mean) / scale };
      }).filter(({ separation }) => separation >= 1.5)
        .sort((a, b) => b.separation - a.separation).slice(0, 8);
      return { first, second, features };
    }));
  });
  pairModels.set(examples, models);
  return models;
}

function resolveSimilarLetters(vector, scores, examples, group) {
  const shape = handShape(vector);
  const candidates = group.filter((word) => scores.get(word) <= 0.085);
  if (candidates.length < 2) return null;
  const beaten = new Set();
  const decisions = new Map(candidates.map((word) => [word, 0]));
  for (const { first, second, features } of getPairModels(examples)) {
    if (!decisions.has(first) || !decisions.has(second) || !features.length) continue;
    const [a, b] = features.reduce(([left, right], feature) => {
      const value = shape[feature.index];
      return [left + Math.abs(value - feature.a) / feature.scale, right + Math.abs(value - feature.b) / feature.scale];
    }, [0, 0]).map((total) => total / features.length);
    if (Math.abs(a - b) < 0.65 || Math.min(a, b) > 2) continue;
    const winner = a < b ? first : second;
    beaten.add(a < b ? second : first);
    decisions.set(winner, decisions.get(winner) + 1);
  }
  return candidates.find((word) => !beaten.has(word) && decisions.get(word) === candidates.length - 1) || null;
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
  const group = CONFUSION_GROUPS.find((letters) => letters.includes(best.word) && letters.includes(second.word));
  const outsideGroup = group && scores.find(({ word }) => !group.includes(word));
  if (group && second.distance - best.distance < 0.035 && outsideGroup.distance - best.distance >= 0.025) {
    const word = resolveSimilarLetters(vector, new Map(scores.map(({ word, distance }) => [word, distance])), examples, group);
    if (word) return { id: word, word };
  }
  if (best.distance > 0.085 || second.distance - best.distance < 0.025) return null;
  return { id: best.word, word: best.word };
}

export function predictFingerspelling(model, hand, profiles, allowOriginal = true) {
  return predictCalibratedLetter(hand, profiles[hand.handedness]) || (allowOriginal && model ? predictLetter(model, hand.landmarks) : null);
}

export function motionSignature(frames, letter) {
  if (frames.length < 8 || frames.at(-1).time - frames[0].time < MOTION_WINDOW * 0.7) return null;
  if (frames.some((frame, index) => index > 0 && frame.time - frames[index - 1].time > 220)) return null;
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
