// The screenshot scenes behind ?shot=start|play|end. Each one plays the real rules forward
// from a fresh round for a fixed number of seconds, steered by a simple autopilot (chain the
// best-scoring word it can find for the letter it needs, preferring fresh letters and hard
// endings), so the frame is what a short game really looks like and the same seed always
// gives the same frame. The end scene's pilot stops answering and lets the clock run out,
// as a player who ran out of words would.
import { STEP } from './config.js';
import { suggestWord } from './dictionary.js';
import { backspace, step, submitWord, typeLetter } from './chain.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const START_SECONDS = 4;
const PLAY_SECONDS = 34;
const END_SECONDS = 92;

/** Chain one word for `state` with the autopilot, or false when it has no answer. */
function autoChain(state) {
  const word = suggestWord(state.needLetter, state.usedWords, state.random);
  if (word === null) return false;
  for (const letter of word) typeLetter(state, letter);
  submitWord(state, word);
  return true;
}

/**
 * Set `state` to the named scene (start, play or end; any other name is start) and return the
 * screen to draw over it and the best score to show.
 */
export function stageShot(name, state) {
  if (name !== 'play' && name !== 'end') {
    for (let index = 0; index < START_SECONDS / STEP; index += 1) step(state, STEP);
    return { screen: SCREEN_TITLE, best: 0 };
  }
  const seconds = name === 'end' ? END_SECONDS : PLAY_SECONDS;
  const plays = name === 'play';
  for (let index = 0; index < seconds / STEP; index += 1) {
    // Both the play and the end scene chain words for the first 30 seconds; the end
    // scene then lets the clock run out, so its frame shows a finished round.
    if (index % 90 === 0 && (plays || index < 30 / STEP)) autoChain(state);
    if (step(state, STEP)) break;
  }
  const over = state.over;
  return { screen: over ? SCREEN_OVER : SCREEN_PLAY, best: state.score };
}

export { backspace };
