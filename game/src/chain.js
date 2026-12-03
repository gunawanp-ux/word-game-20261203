// Chainspell's rules, as pure state: no drawing, no input, no clock of its own. A round is
// 90 seconds of chaining words: each new word must start with the last letter of the word
// before it, and no word may be used twice. The twist is the alphabet itself: the first time
// a letter STARTS a word in a round it pays a fresh-letter bonus, and the strip shows which
// letters are still fresh — so a good player steers the chain toward letters they have not
// started from yet. Words score by length, a streak grows the bonus, and ending on a hard
// letter (j, q, x, z, v, k) pays extra because the next word is tough to find.
import {
  FLASH_SECONDS,
  FRESH_LETTER_BONUS,
  HARD_END_BONUS,
  HARD_END_LETTERS,
  HINT_COST,
  MIN_WORD,
  POINTS_PER_LETTER,
  ROUND_SECONDS,
  SKIP_COST,
  STEP,
  STREAK_BONUS,
} from './config.js';
import { isWord, suggestWord, wordsStarting } from './dictionary.js';

export const EVENT_NONE = 0;
export const EVENT_GOOD = 1;
export const EVENT_BAD = 2;
export const EVENT_OVER = 4;

/** The letters a chain can start on, in alphabet order, for the strip the game draws. */
export const ALPHABET = 'abcdefghijklmnopqrstuvwxyz'.split('');

/**
 * A fresh round. `random` picks the opening letter and the hint words; `onTick` is called
 * with the seconds left each whole second, so the loop can announce the countdown.
 */
export function createChain(random) {
  const state = {
    random,
    timeLeft: ROUND_SECONDS,
    score: 0,
    streak: 0,
    bestStreak: 0,
    chain: [],
    usedWords: new Set(),
    usedStarts: new Set(),
    needLetter: null,
    typed: '',
    flash: '',
    flashGood: false,
    flashTime: 0,
    hintWord: '',
    over: false,
    longest: '',
    lastWholeSecond: ROUND_SECONDS,
  };
  startRound(state);
  return state;
}

/** Pick a fresh opening letter that has answers, and clear the round. */
function startRound(state) {
  const openers = ALPHABET.filter((letter) => wordsStarting(letter).length > 0);
  state.needLetter = openers[Math.floor(state.random() * openers.length)];
  state.timeLeft = ROUND_SECONDS;
  state.score = 0;
  state.streak = 0;
  state.bestStreak = 0;
  state.chain = [];
  state.usedWords = new Set();
  state.usedStarts = new Set();
  state.typed = '';
  state.flash = '';
  state.flashGood = false;
  state.flashTime = 0;
  state.hintWord = '';
  state.over = false;
  state.longest = '';
  state.lastWholeSecond = ROUND_SECONDS;
}

/** Start a new round with the same rules (a fresh opening letter). */
export function restart(state) {
  startRound(state);
}

/** What the next word must start with, upper-case for the screen. */
export function needLetterUpper(state) {
  return state.needLetter.toUpperCase();
}

/** The letters still free to start a word, for the alphabet strip. */
export function freeLetters(state) {
  return ALPHABET.filter((letter) => !state.usedStarts.has(letter));
}

/** True when some wordbook word can still answer the letter the chain needs. */
export function canContinue(state) {
  return wordsStarting(state.needLetter).some((word) => !state.usedWords.has(word));
}

function flash(state, message, good) {
  state.flash = message;
  state.flashGood = good;
  state.flashTime = FLASH_SECONDS;
}

/** The points a word earns, before the streak is counted. */
function wordPoints(word) {
  let points = word.length * POINTS_PER_LETTER;
  if (HARD_END_LETTERS.has(word[word.length - 1])) points += HARD_END_BONUS;
  return points;
}

/**
 * Try to chain `word` (already lower-cased). Returns an event flag and sets the flash the
 * screen shows: the reason a word fails is always named, never hidden.
 */
export function submitWord(state, word) {
  if (state.over) return EVENT_NONE;
  if (word.length < MIN_WORD) {
    flash(state, `Too short — words need ${MIN_WORD} letters or more.`, false);
    state.streak = 0;
    return EVENT_BAD;
  }
  if (word[0] !== state.needLetter) {
    flash(state, `Must start with ${needLetterUpper(state)} — the last letter of the chain.`, false);
    state.streak = 0;
    return EVENT_BAD;
  }
  if (state.usedWords.has(word)) {
    flash(state, `“${word}” is already in the chain — find another ${needLetterUpper(state)} word.`, false);
    state.streak = 0;
    return EVENT_BAD;
  }
  if (!isWord(word)) {
    flash(state, `“${word}” is not in the wordbook — try another.`, false);
    state.streak = 0;
    return EVENT_BAD;
  }
  const fresh = !state.usedStarts.has(word[0]);
  let points = wordPoints(word) + state.streak * STREAK_BONUS;
  if (fresh) points += FRESH_LETTER_BONUS;
  state.score += points;
  state.streak += 1;
  state.bestStreak = Math.max(state.bestStreak, state.streak);
  state.chain.push(word);
  state.usedWords.add(word);
  state.usedStarts.add(word[0]);
  if (word.length > state.longest.length) state.longest = word;
  state.needLetter = word[word.length - 1];
  state.typed = '';
  state.hintWord = '';
  const tail = HARD_END_LETTERS.has(word[word.length - 1])
    ? ` Hard ending — +${HARD_END_BONUS} bonus!`
    : '';
  const freshNote = fresh ? ` Fresh letter — +${FRESH_LETTER_BONUS}!` : '';
  flash(state, `+${points} — “${word}” chained! Next: ${needLetterUpper(state)}.${freshNote}${tail}`, true);
  return EVENT_GOOD;
}

/** Reveal one word that answers the chain, for the hint price; the streak survives a hint. */
export function useHint(state) {
  if (state.over) return EVENT_NONE;
  if (state.score < HINT_COST) {
    flash(state, `A hint costs ${HINT_COST} points — you have ${state.score}.`, false);
    return EVENT_BAD;
  }
  const word = suggestWord(state.needLetter, state.usedWords, state.random);
  if (word === null) {
    flash(state, `No word left for ${needLetterUpper(state)} — skip instead.`, false);
    return EVENT_BAD;
  }
  state.score -= HINT_COST;
  state.hintWord = word;
  flash(state, `Hint (−${HINT_COST}): try “${word}”. Type it to chain it!`, true);
  return EVENT_GOOD;
}

/**
 * Give up on the letter the chain needs: a new opening letter is drawn, the streak breaks,
 * and the skip costs points (never below zero).
 */
export function useSkip(state) {
  if (state.over) return EVENT_NONE;
  const free = ALPHABET.filter((letter) => letter !== state.needLetter && wordsStarting(letter).length > 0);
  if (free.length === 0) return EVENT_NONE;
  state.score = Math.max(0, state.score - SKIP_COST);
  state.streak = 0;
  state.typed = '';
  state.hintWord = '';
  state.needLetter = free[Math.floor(state.random() * free.length)];
  flash(state, `Skipped (−${SKIP_COST}). New start: ${needLetterUpper(state)}.`, true);
  return EVENT_GOOD;
}

/** Type one letter (only a–z, at most 14 letters); returns true when it landed. */
export function typeLetter(state, letter) {
  if (state.over || state.typed.length >= 14) return false;
  if (!/^[a-z]$/.test(letter)) return false;
  state.typed += letter;
  return true;
}

/** Delete the last typed letter. */
export function backspace(state) {
  state.typed = state.typed.slice(0, -1);
}

/**
 * Advance the round by `dt` seconds. Returns EVENT_OVER the moment the clock runs out.
 * A round that cannot continue (no word left for the needed letter) ends early with the
 * same flag, and says so, rather than stranding the player.
 */
export function step(state, dt) {
  if (state.over) return EVENT_NONE;
  if (state.flashTime > 0) state.flashTime = Math.max(0, state.flashTime - dt);
  state.timeLeft -= dt;
  const whole = Math.ceil(state.timeLeft);
  if (whole !== state.lastWholeSecond) state.lastWholeSecond = whole;
  if (state.timeLeft <= 0) {
    state.timeLeft = 0;
    state.over = true;
    return EVENT_OVER;
  }
  if (state.chain.length > 0 && !canContinue(state)) {
    state.over = true;
    flash(state, `No ${needLetterUpper(state)} word is left — the chain is done!`, true);
    return EVENT_OVER;
  }
  return EVENT_NONE;
}

/** Whole seconds left, for the timer bar and the countdown. */
export function secondsLeft(state) {
  return Math.ceil(state.timeLeft);
}

export { STEP };
