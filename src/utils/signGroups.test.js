import test from 'node:test';
import assert from 'node:assert/strict';
import { classify } from './classifier.js';
import { groupRecordings, recognitionExamples } from './signGroups.js';

test('two signers can match the same sign using different recordings', () => {
  const recording = (id, word, value) => ({
    id, word, handCount: 1,
    samples: Array.from({ length: 15 }, () => ({ vector: Array(63).fill(value) })),
  });
  const recordings = [recording('a', 'Thank you', 0), recording('b', 'thank  YOU', 1)];
  const groups = groupRecordings(recordings);
  assert.equal(groups.length, 1);
  assert.equal(groups[0].recordings.length, 2);
  const examples = recognitionExamples(groups);
  for (const entry of recordings) {
    const match = classify({ handCount: 1, vector: entry.samples[0].vector }, examples);
    assert.equal(match.id, groups[0].id);
    assert.equal(match.word, 'Thank you');
  }
});
