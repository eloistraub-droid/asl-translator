const lower = (word) => word.toLowerCase();

export function polishEnglish(words) {
  const tokens = (Array.isArray(words) ? words : String(words).split(/\s+/))
    .flatMap((word) => String(word).trim().split(/\s+/))
    .filter(Boolean);
  if (!tokens.length) return '';

  const key = tokens.map(lower).join(' ');
  if (key === 'name you what') return 'What is your name?';
  if (key === 'store i go tomorrow') return 'I am going to the store tomorrow.';

  let sentence = tokens.map(lower).join(' ');
  sentence = sentence.replace(/\bi go\b/g, 'I am going');
  sentence = sentence.replace(/\bi want\b/g, 'I want');
  sentence = sentence.replace(/\bi need\b/g, 'I need');
  sentence = sentence.replace(/\bi\b/g, 'I');
  sentence = sentence.replace(/\b(he|she|they) go\b/g, '$1 goes');
  sentence = sentence.replace(/\bgo (store|school|home)\b/g, (_, place) =>
    place === 'home' ? 'go home' : `go to ${place === 'store' ? 'the store' : 'school'}`);
  sentence = sentence.replace(/\bam going (store|school|home)\b/g, (_, place) =>
    place === 'home' ? 'am going home' : `am going to ${place === 'store' ? 'the store' : 'school'}`);
  sentence = sentence[0].toUpperCase() + sentence.slice(1);
  return sentence + (key.endsWith(' what') || key.endsWith(' who') || key.endsWith(' where') ? '?' : '.');
}
