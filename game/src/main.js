// Boot and the one loop: input is read every frame, the round advances in fixed 1/60 s steps
// (several in a slow frame, none in a fast one), and the renderer paints what is there. The
// game moves between four screens: title, play, paused and game over.
//
// ?seed=N fixes the opening letter and the hint words. ?shot=start|play|end (with &seed=N)
// stages that scene instead of running the loop, paints it twice and sets window.__shotReady
// for a screenshot.
import { BEST_KEY, STEP } from './config.js';
import { createRandom } from './random.js';
import {
  backspace,
  createChain,
  EVENT_OVER,
  restart,
  step,
  submitWord,
  typeLetter,
  useHint,
  useSkip,
} from './chain.js';
import {
  ACTION_CONFIRM,
  ACTION_HINT,
  ACTION_PAUSE,
  ACTION_SKIP,
  ACTION_SUBMIT,
  createInput,
} from './input.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const state = createChain(createRandom(seed));
const renderer = createRenderer(canvas);

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best score then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, state);
  let painted = 0;
  function paint() {
    renderer.draw(state, scene.screen, scene.best);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();
  // A read-only handle for play-testing (screenshots, automation): the live round state.
  window.__chainspell = { state, get screen() { return screen; }, get best() { return best; } };

  // Screen readers (and anyone watching the page's text) hear the screen changes and each result.
  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    restart(state);
    accumulator = 0;
    screen = SCREEN_PLAY;
    announce(`Playing. First word must start with ${state.needLetter.toUpperCase()}.`);
  }

  function endGame() {
    screen = SCREEN_OVER;
    if (state.score > best) {
      best = state.score;
      saveBest(best);
    }
    announce(`Time up. Score ${state.score}. Best ${best}. ${state.chain.length} words chained.`);
  }

  function handleTap(point) {
    const logical = renderer.toLogical(point);
    for (const region of renderer.hitRegions(screen, state)) {
      if (
        logical.x >= region.x &&
        logical.x <= region.x + region.w &&
        logical.y >= region.y &&
        logical.y <= region.y + region.h
      ) {
        if (region.id === 'start') startGame();
        else if (region.id === 'hint' && screen === SCREEN_PLAY) useHint(state);
        else if (region.id === 'skip' && screen === SCREEN_PLAY) useSkip(state);
        else if (region.id === 'enter' && screen === SCREEN_PLAY) submitWord(state, state.typed);
        else if (region.id === 'backspace' && screen === SCREEN_PLAY) backspace(state);
        else if (region.id.startsWith('key:') && screen === SCREEN_PLAY) typeLetter(state, region.id.slice(4));
        return;
      }
    }
    // A tap anywhere else on the title or game-over screen starts a round; on play it does nothing.
    if (screen === SCREEN_TITLE || screen === SCREEN_OVER) startGame();
    else if (screen === SCREEN_PAUSED) screen = SCREEN_PLAY;
  }

  function handleActions() {
    // Letters first, then the one-shot presses: Enter must submit the word that was just
    // typed, not the one from the frame before it.
    for (const char of input.takeTyped()) {
      if (screen !== SCREEN_PLAY) break;
      if (char === '\b') backspace(state);
      else typeLetter(state, char);
    }
    const actions = input.takeActions();
    if (actions & ACTION_CONFIRM && (screen === SCREEN_TITLE || screen === SCREEN_OVER)) startGame();
    else if (actions & ACTION_PAUSE && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    } else if (actions & (ACTION_PAUSE | ACTION_CONFIRM) && screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      announce('Playing.');
    } else if (actions & ACTION_SUBMIT && screen === SCREEN_PLAY) submitWord(state, state.typed);
    else if (actions & ACTION_HINT && screen === SCREEN_PLAY) useHint(state);
    else if (actions & ACTION_SKIP && screen === SCREEN_PLAY) useSkip(state);
    const tap = input.takeTap();
    if (tap) handleTap(tap);
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    if (screen === SCREEN_PLAY) {
      while (accumulator >= STEP && screen === SCREEN_PLAY) {
        if (step(state, STEP) & EVENT_OVER) endGame();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    renderer.draw(state, screen, best);
  }

  // Leaving the tab pauses a running game rather than letting the clock run unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Chainspell. Press Space or click to start.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
