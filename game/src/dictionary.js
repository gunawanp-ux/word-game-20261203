// The wordbook, indexed for play: fast lookups, words by starting letter, and a pick of a
// word a player could still chain to (used by hints and by the screenshot autopilot).
import { WORDS } from './words.js';

/** Every wordbook word, lower-case, for exact membership checks. */
export const WORD_SET = new Set(WORDS);

/** The wordbook grouped by first letter, each group in book order. */
export const BY_START = new Map();
for (const word of WORDS) {
  const letter = word[0];
  if (!BY_START.has(letter)) BY_START.set(letter, []);
  BY_START.get(letter).push(word);
}

/** True when `word` is a wordbook word. */
export function isWord(word) {
  return WORD_SET.has(word);
}

/** The wordbook words starting with `letter` (an empty list when there are none). */
export function wordsStarting(letter) {
  return BY_START.get(letter) ?? [];
}

/**
 * One word starting with `letter` that the player has not chained yet, chosen with `random`;
 * prefers a word whose last letter still has answers of its own, so a hint never strands
 * the chain. Null when no word is left.
 */
export function suggestWord(letter, usedWords, random) {
  const candidates = wordsStarting(letter).filter((word) => !usedWords.has(word));
  if (candidates.length === 0) return null;
  const scored = candidates.map((word) => {
    const tail = word[word.length - 1];
    const followOn = wordsStarting(tail).some((next) => !usedWords.has(next));
    return { word, score: followOn ? 2 : 0 };
  });
  const best = Math.max(...scored.map((entry) => entry.score));
  const good = scored.filter((entry) => entry.score === best).map((entry) => entry.word);
  return good[Math.floor(random() * good.length)];
}
