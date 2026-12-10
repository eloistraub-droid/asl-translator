import { normalizeAlphabetHand, predictLetter } from './alphabetModel.js';
import { normalizedDistance } from './classifier.js';

export const ABC = ['A', 'B', 'C'];
export const TAKES_PER_LETTER = 3;
const STORAGE_KEY = 'asl-fingerspelling-abc-v1';

export function loadCalibration() {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY)) || {};
  } catch {
    return {};
  }
}

export function saveCalibration(handedness, examples) {
  const profiles = { ...loadCalibration(), [handedness]: examples };
  localStorage.setItem(STORAGE_KEY, JSON.stringify(profiles));
}

export function predictCalibratedLetter(hand, examples) {
  if (!examples) return null;
  const vector = normalizeAlphabetHand(hand.landmarks);
  if (!vector) return null;

  const scores = ABC.map((word) => {
    const takes = examples[word];
    if (!Array.isArray(takes) || takes.length < TAKES_PER_LETTER) return { word, distance: Infinity };
    const distances = takes.map((take) => normalizedDistance(vector, take)).sort((a, b) => a - b);
    return { word, distance: (distances[0] + distances[1]) / 2 };
  }).sort((a, b) => a.distance - b.distance);
  const [best, second] = scores;
  if (!Number.isFinite(second.distance) || best.distance > 0.085 || second.distance - best.distance < 0.025) return null;
  return { id: best.word, word: best.word };
}

export function predictFingerspelling(model, hand, profiles) {
  return predictCalibratedLetter(hand, profiles[hand.handedness]) || predictLetter(model, hand.landmarks);
}
