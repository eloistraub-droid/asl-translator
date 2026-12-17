import { isMovingSign } from './classifier.js';

export const normalizeLabel = (word) => word.trim().replace(/\s+/g, ' ').toLowerCase();

export function groupRecordings(recordings) {
  const groups = new Map();
  for (const recording of recordings) {
    const key = JSON.stringify([normalizeLabel(recording.word), recording.handCount, isMovingSign(recording)]);
    if (!groups.has(key)) groups.set(key, { ...recording, id: key, recordings: [] });
    groups.get(key).recordings.push(recording);
  }
  return [...groups.values()];
}

export function recognitionExamples(signs) {
  return signs.flatMap((sign) =>
    sign.recordings.map((recording) => ({ ...recording, id: sign.id, word: sign.word }))
  );
}
