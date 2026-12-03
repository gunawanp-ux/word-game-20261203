// Every tuning number and colour in one place. The playfield is a fixed 1280x720 logical area;
// the renderer scales it to the window, so no rule below depends on the screen size.
export const FIELD = { width: 1280, height: 720 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** Seconds in one round of Chainspell. */
export const ROUND_SECONDS = 90;

/** A chained word must be at least this long. */
export const MIN_WORD = 3;

/** Points per letter of a chained word. */
export const POINTS_PER_LETTER = 10;

/** Bonus points for each word in a row without a miss or a skip. */
export const STREAK_BONUS = 5;

/** Points a hint costs. */
export const HINT_COST = 25;

/** Points a skip costs (and it breaks the streak). */
export const SKIP_COST = 15;

/** Bonus for starting a word from a letter no word has started from yet this round. */
export const FRESH_LETTER_BONUS = 15;
export const HARD_END_BONUS = 20;
export const HARD_END_LETTERS = new Set(['j', 'q', 'x', 'z', 'v', 'k']);

/** Seconds a feedback flash (good or bad) stays on screen. */
export const FLASH_SECONDS = 1.4;

export const PALETTE = {
  backdrop: '#141a26',
  panel: '#1e2635',
  panelEdge: '#33405a',
  chain: '#232f45',
  text: '#eef1f5',
  muted: '#93a0b8',
  accent: '#f2c94c',
  good: '#5ec98a',
  bad: '#e5534b',
  key: '#2a364e',
  keyUsed: '#1a2233',
  tile: '#f2c94c',
  tileText: '#141a26',
  timer: '#4fc3f7',
  timerLow: '#e5534b',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best score is kept between visits (this browser only). */
export const BEST_KEY = 'chainspell.best';
