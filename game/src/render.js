// Everything the player sees: one canvas, drawn in the fixed 1280x720 logical field and
// scaled to the window. Four screens: title (the how-to-play), play, paused and game over.
// The play screen shows the chain so far, the letter the next word must start with, the
// alphabet strip (fresh letters bright, used letters dim), the typed word, the feedback line,
// the timer, and a clickable on-screen keyboard beside Hint and Skip buttons.
import { FIELD, FONT, HINT_COST, MIN_WORD, PALETTE, ROUND_SECONDS, SKIP_COST } from './config.js';
import { ALPHABET, needLetterUpper, secondsLeft } from './chain.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

const KEY_ROWS = ['qwertyuiop', 'asdfghjkl', 'zxcvbnm'];
const KEY_W = 52;
const KEY_H = 52;
const KEY_GAP = 6;
const KEY_TOP = 516;
const HINT = { x: 1050, y: 300, w: 170, h: 52 };
const SKIP = { x: 1050, y: 364, w: 170, h: 52 };

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');

  function fit() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const width = canvas.clientWidth * dpr;
    const height = canvas.clientHeight * dpr;
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
    const scale = Math.min(canvas.width / FIELD.width, canvas.height / FIELD.height);
    ctx.setTransform(scale, 0, 0, scale, (canvas.width - FIELD.width * scale) / 2, (canvas.height - FIELD.height * scale) / 2);
  }

  function text(str, x, y, size, color, align = 'left', weight = 'normal') {
    ctx.font = `${weight} ${size}px ${FONT}`;
    ctx.fillStyle = color;
    ctx.textAlign = align;
    ctx.textBaseline = 'middle';
    ctx.fillText(str, x, y);
  }

  function box(x, y, w, h, fill, stroke = null, radius = 8) {
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, radius);
    ctx.fillStyle = fill;
    ctx.fill();
    if (stroke) {
      ctx.strokeStyle = stroke;
      ctx.lineWidth = 2;
      ctx.stroke();
    }
  }

  function button(rect, label, sub, enabled = true) {
    box(rect.x, rect.y, rect.w, rect.h, enabled ? PALETTE.key : PALETTE.keyUsed, PALETTE.panelEdge, 10);
    text(label, rect.x + rect.w / 2, rect.y + (sub ? 20 : rect.h / 2), 20, enabled ? PALETTE.text : PALETTE.muted, 'center', 'bold');
    if (sub) text(sub, rect.x + rect.w / 2, rect.y + 40, 13, PALETTE.muted, 'center');
  }

  /** Where each keyboard key sits, in logical coordinates. */
  function keyRects() {
    const rects = [];
    KEY_ROWS.forEach((row, rowIndex) => {
      const rowWidth = row.length * KEY_W + (row.length - 1) * KEY_GAP;
      let x = (FIELD.width - rowWidth) / 2;
      if (rowIndex === 1) x += 14;
      if (rowIndex === 2) x += 30;
      const y = KEY_TOP + rowIndex * (KEY_H + KEY_GAP);
      for (const letter of row) {
        rects.push({ letter, x, y, w: KEY_W, h: KEY_H });
        x += KEY_W + KEY_GAP;
      }
    });
    return rects;
  }

  /** The clickable regions on `screen`: buttons and keyboard keys, as {x, y, w, h, id}. */
  function hitRegions(screen, state) {
    const regions = [];
    if (screen === SCREEN_TITLE || screen === SCREEN_OVER) {
      regions.push({ x: 490, y: 560, w: 300, h: 64, id: 'start' });
      return regions;
    }
    if (screen !== SCREEN_PLAY) return regions;
    for (const key of keyRects()) regions.push({ ...key, id: `key:${key.letter}` });
    const enterW = 92;
    // The wide keys sit beside the bottom row (zxcvbnm), never over it.
    const row3X = (FIELD.width - (7 * KEY_W + 6 * KEY_GAP)) / 2 + 30;
    const row3W = 7 * KEY_W + 6 * KEY_GAP;
    regions.push({ x: row3X - 8 - enterW, y: KEY_TOP + 2 * (KEY_H + KEY_GAP), w: enterW, h: KEY_H, id: 'enter' });
    regions.push({ x: row3X + row3W + 8, y: KEY_TOP + 2 * (KEY_H + KEY_GAP), w: enterW, h: KEY_H, id: 'backspace' });
    regions.push({ ...HINT, id: 'hint' });
    regions.push({ ...SKIP, id: 'skip' });
    return regions;
  }

  function drawTopBar(state, screen) {
    box(0, 0, FIELD.width, 64, PALETTE.panel);
    text('CHAINSPELL', 28, 33, 30, PALETTE.accent, 'left', 'bold');
    text('chain words · mind the alphabet', 250, 34, 16, PALETTE.muted);
    text(`SCORE  ${state.score}`, 640, 33, 26, PALETTE.text, 'center', 'bold');
    text(`BEST  ${state.best}`, 1000, 33, 20, PALETTE.muted, 'center');
    const left = secondsLeft(state);
    const frac = state.timeLeft / ROUND_SECONDS;
    const barW = 180;
    box(1080, 20, barW, 24, PALETTE.keyUsed, null, 6);
    box(1080, 20, barW * frac, 24, left <= 10 ? PALETTE.timerLow : PALETTE.timer, null, 6);
    text(`${left}s`, 1170, 33, 16, PALETTE.text, 'center', 'bold');
    if (screen === SCREEN_PLAY && state.streak >= 2) {
      text(`STREAK x${state.streak}`, 880, 33, 18, PALETTE.accent, 'center', 'bold');
    }
  }

  function drawAlphabet(state) {
    text('ALPHABET — bright letters are still fresh (+15 first time they start a word)', 40, 448, 15, PALETTE.muted);
    const size = 30;
    const gap = 8;
    const total = ALPHABET.length * size + (ALPHABET.length - 1) * gap;
    let x = (FIELD.width - total) / 2;
    const y = 470;
    for (const letter of ALPHABET) {
      const fresh = !state.usedStarts.has(letter);
      const isNeed = letter === state.needLetter;
      box(x, y, size, size, isNeed ? PALETTE.tile : fresh ? PALETTE.key : PALETTE.keyUsed, isNeed ? PALETTE.tile : PALETTE.panelEdge, 6);
      text(letter.toUpperCase(), x + size / 2, y + size / 2 + 1, 17, isNeed ? PALETTE.tileText : fresh ? PALETTE.text : PALETTE.muted, 'center', 'bold');
      x += size + gap;
    }
  }

  function drawChain(state) {
    box(40, 96, 1200, 108, PALETTE.chain, PALETTE.panelEdge, 12);
    if (state.chain.length === 0) {
      text('Your chain starts here — type any word beginning with the letter below.', 64, 132, 19, PALETTE.muted);
      text('Long words score more. Chain without a miss to grow your streak.', 64, 166, 19, PALETTE.muted);
      return;
    }
    text('CHAIN', 64, 122, 14, PALETTE.muted, 'left', 'bold');
    let x = 64;
    let y = 152;
    const shown = state.chain.slice(-14);
    for (const word of shown) {
      ctx.font = `bold 22px ${FONT}`;
      const w = ctx.measureText(word).width + 28;
      if (x + w > 1200) {
        x = 64;
        y += 40;
      }
      const last = word === state.chain[state.chain.length - 1];
      box(x, y - 18, w, 36, last ? PALETTE.tile : PALETTE.key, last ? null : PALETTE.panelEdge, 18);
      text(word, x + 14, y + 1, 22, last ? PALETTE.tileText : PALETTE.text, 'left', 'bold');
      x += w + 10;
    }
    if (state.chain.length > shown.length) text(`… +${state.chain.length - shown.length} earlier`, x + 6, y + 1, 16, PALETTE.muted);
  }

  function drawNeed(state) {
    box(40, 224, 560, 116, PALETTE.panel, PALETTE.panelEdge, 12);
    text('NEXT WORD MUST START WITH', 64, 252, 15, PALETTE.muted, 'left', 'bold');
    box(64, 268, 64, 56, PALETTE.tile, null, 10);
    text(needLetterUpper(state), 96, 297, 40, PALETTE.tileText, 'center', 'bold');
    text(`Type a word starting with ${needLetterUpper(state)}, then Enter.`, 148, 282, 18, PALETTE.text);
    text(`No repeats · at least ${MIN_WORD} letters`, 148, 310, 15, PALETTE.muted);
  }

  function drawTyped(state) {
    box(640, 224, 580, 116, PALETTE.panel, PALETTE.panelEdge, 12);
    text('YOUR WORD', 664, 252, 15, PALETTE.muted, 'left', 'bold');
    const shown = state.typed === '' ? '…' : state.typed;
    text(shown, 664, 296, 40, state.typed === '' ? PALETTE.muted : PALETTE.text, 'left', 'bold');
    if (state.hintWord) text(`hint: ${state.hintWord}`, 1000, 252, 15, PALETTE.good, 'left', 'bold');
  }

  function drawFlash(state) {
    if (state.flashTime <= 0 || !state.flash) return;
    const alpha = Math.min(1, state.flashTime / 0.5);
    ctx.globalAlpha = alpha;
    box(40, 356, 980, 44, state.flashGood ? '#173a28' : '#3d1d1b', state.flashGood ? PALETTE.good : PALETTE.bad, 10);
    text(state.flash, 60, 379, 18, state.flashGood ? PALETTE.good : '#ff9d97');
    ctx.globalAlpha = 1;
  }

  function drawKeyboard(state) {
    for (const key of keyRects()) {
      const isNeed = key.letter === state.needLetter;
      box(key.x, key.y, key.w, key.h, isNeed ? PALETTE.tile : PALETTE.key, PALETTE.panelEdge, 8);
      text(key.letter.toUpperCase(), key.x + key.w / 2, key.y + key.h / 2 + 1, 20, isNeed ? PALETTE.tileText : PALETTE.text, 'center', 'bold');
    }
    const enterW = 92;
    const row3X = (FIELD.width - (7 * KEY_W + 6 * KEY_GAP)) / 2 + 30;
    const row3W = 7 * KEY_W + 6 * KEY_GAP;
    const enterX = row3X - 8 - enterW;
    const backX = row3X + row3W + 8;
    const rowY = KEY_TOP + 2 * (KEY_H + KEY_GAP);
    box(enterX, rowY, enterW, KEY_H, PALETTE.tile, null, 8);
    text('ENTER', enterX + enterW / 2, rowY + KEY_H / 2 + 1, 17, PALETTE.tileText, 'center', 'bold');
    box(backX, rowY, enterW, KEY_H, PALETTE.key, PALETTE.panelEdge, 8);
    text('DEL', backX + enterW / 2, rowY + KEY_H / 2 + 1, 17, PALETTE.text, 'center', 'bold');
  }

  function drawTitle(state) {
    box(0, 0, FIELD.width, FIELD.height, PALETTE.backdrop);
    text('CHAINSPELL', 640, 120, 72, PALETTE.accent, 'center', 'bold');
    text('the word-chain game where the alphabet is the board', 640, 168, 22, PALETTE.muted, 'center');
    box(290, 210, 700, 300, PALETTE.panel, PALETTE.panelEdge, 14);
    text('HOW TO PLAY', 640, 244, 20, PALETTE.text, 'center', 'bold');
    const lines = [
      '1 · Type a word, press Enter. Each word must start with',
      '      the LAST letter of the word before it.',
      '2 · No word twice. Longer words score more points.',
      '3 · THE TWIST — the alphabet strip: the first time a letter',
      '      STARTS a word it pays +15. Steer the chain toward',
      '      letters you have not started from yet.',
      '4 · End a word on J, Q, X, Z, V or K for a +20 bonus —',
      '      the next word is hard to find, so it pays.',
      '5 · 90 seconds. Streaks grow the bonus. H costs 25, S skips.',
    ];
    lines.forEach((line, i) => text(line, 330, 282 + i * 32, 19, PALETTE.text));
    box(490, 560, 300, 64, PALETTE.tile, null, 12);
    text('START  (Space / click)', 640, 593, 22, PALETTE.tileText, 'center', 'bold');
    text(`Best score: ${state.best}`, 640, 660, 18, PALETTE.muted, 'center');
    text('Keyboard: type letters · Enter chains · H hint · S skip · P pause', 640, 690, 15, PALETTE.muted, 'center');
  }

  function drawPaused(state) {
    ctx.fillStyle = 'rgba(10, 14, 22, 0.78)';
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    text('PAUSED', 640, 320, 56, PALETTE.text, 'center', 'bold');
    text('Press P, Space or click to keep playing', 640, 380, 20, PALETTE.muted, 'center');
  }

  function drawOver(state) {
    box(0, 0, FIELD.width, FIELD.height, PALETTE.backdrop);
    text('TIME UP!', 640, 110, 60, PALETTE.accent, 'center', 'bold');
    text(`You scored ${state.score} points`, 640, 168, 26, PALETTE.text, 'center');
    if (state.score >= state.best && state.score > 0) text('NEW BEST!', 640, 208, 24, PALETTE.good, 'center', 'bold');
    else text(`Best: ${state.best}`, 640, 208, 20, PALETTE.muted, 'center');
    box(340, 250, 600, 210, PALETTE.panel, PALETTE.panelEdge, 14);
    const rows = [
      ['Words chained', String(state.chain.length)],
      ['Longest word', state.longest ? `${state.longest} (${state.longest.length} letters)` : '—'],
      ['Best streak', `x${state.bestStreak}`],
      ['Fresh letters used', `${state.usedStarts.size} of 26`],
    ];
    rows.forEach(([label, value], i) => {
      text(label, 380, 288 + i * 42, 20, PALETTE.muted);
      text(value, 900, 288 + i * 42, 20, PALETTE.text, 'right', 'bold');
    });
    if (state.chain.length > 0) {
      text('Your chain:', 640, 500, 18, PALETTE.muted, 'center', 'bold');
      const joined = state.chain.join(' → ');
      ctx.font = `18px ${FONT}`;
      const maxW = 1000;
      const words = joined.split(' → ');
      let line = '';
      let y = 528;
      for (const word of words) {
        const test = line === '' ? word : `${line} → ${word}`;
        if (ctx.measureText(test).width > maxW && line !== '') {
          text(line, 640, y, 18, PALETTE.text, 'center');
          line = word;
          y += 26;
        } else line = test;
      }
      if (line) text(line, 640, y, 18, PALETTE.text, 'center');
    }
    box(490, 600, 300, 64, PALETTE.tile, null, 12);
    text('PLAY AGAIN  (Space)', 640, 633, 22, PALETTE.tileText, 'center', 'bold');
  }

  function drawPlay(state) {
    drawTopBar(state, SCREEN_PLAY);
    drawChain(state);
    drawNeed(state);
    drawTyped(state);
    drawFlash(state);
    button(HINT, `HINT  (H)`, `−${HINT_COST} pts`, state.score >= HINT_COST);
    button(SKIP, `SKIP  (S)`, `−${SKIP_COST} pts`, true);
    drawAlphabet(state);
    drawKeyboard(state);
    text('Click the keys or type on your keyboard · Enter chains your word', 640, 712, 14, PALETTE.muted, 'center');
  }

  return {
    /** Paint `screen` over `state`; `best` is shown in the top bar. */
    draw(state, screen, best) {
      fit();
      ctx.clearRect(0, 0, FIELD.width, FIELD.height);
      ctx.fillStyle = PALETTE.backdrop;
      ctx.fillRect(0, 0, FIELD.width, FIELD.height);
      const shown = { ...state, best };
      if (screen === SCREEN_TITLE) drawTitle(shown);
      else if (screen === SCREEN_OVER) drawOver(shown);
      else {
        drawPlay(shown);
        if (screen === SCREEN_PAUSED) drawPaused(shown);
      }
    },
    hitRegions,
    /** Map a tap in canvas pixels to logical field coordinates. */
    toLogical(point) {
      const scale = Math.min(canvas.width / FIELD.width, canvas.height / FIELD.height);
      return {
        x: (point.x * (canvas.width / canvas.clientWidth) - (canvas.width - FIELD.width * scale) / 2) / scale,
        y: (point.y * (canvas.height / canvas.clientHeight) - (canvas.height - FIELD.height * scale) / 2) / scale,
      };
    },
  };
}
