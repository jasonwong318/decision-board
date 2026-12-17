/**
 * The classic board — the red 40×40 toy, traced from a photograph of it.
 *
 * The panel is not a lattice of pins. It is one milled maze: twelve rows of
 * slots running the full width, each row a zigzag of four tilted segments, with
 * a hairpin bend at either edge joining the rows in pairs. Holes drop the ball
 * from one row to the next, alternating between the centre column and the two
 * inner ones. A short slot at the top takes the ball in; a channel along the
 * bottom carries it to one of three pockets — ✕, ↻, ✓.
 *
 * The tilt is what makes it a decision machine rather than a drawing. Along
 * every row the columns alternate between peaks and valleys, and the holes are
 * all in the valleys. A ball arriving on a peak can only roll off it one way or
 * the other — that is a fork, and it is a genuine 50/50 from rng.js — and it
 * then rolls downhill until it drops through the hole it lands on.
 *
 * Columns, left to right: L (the left hairpins), A, B (centre), C, R.
 *
 *   row 0      top slot, A–C only. B is a peak (the ball enters there).
 *   even rows  A and C are valleys with a hole down; L, B, R are peaks.
 *   odd rows   B is a valley with a hole down; L and R are valleys that turn
 *              round a hairpin into the row below; A and C are peaks.
 *   last row   the bottom channel: pockets sit in the L, B and R valleys.
 *
 * Paths merge — round a hairpin and back, or across the middle and back, both
 * arrive at the same hole — which is why this board is biased and the evolved
 * one is not. The bias turns out to live entirely in the last row: ↻ sits in
 * the valley between both final drops, so it catches half of every ball
 * whatever the maze above did, while ✕ and ✓ can each be reached from one side
 * only. That is the board, reproduced rather than corrected.
 */

import { defaultBitSource } from './rng.js';

export const COLUMNS = ['L', 'A', 'B', 'C', 'R'];

/** Hairpin bends down each side. The photographed panel has six. */
export const CLASSIC_PAIRS = 6;

/** Rows of slots: the top slot, two per hairpin pair, and the bottom channel. */
export const CLASSIC_ROWS = 2 * CLASSIC_PAIRS + 2;
export const BOTTOM_ROW = CLASSIC_ROWS - 1;

/** Most forks a single ball can meet: top, two per pair, bottom. */
export const CLASSIC_MAX_FORKS = 2 + 2 * CLASSIC_PAIRS;

/**
 * The three pockets along the bottom edge, left to right, exactly as they are
 * printed on the physical board: ✕ / ↻ / ✓. Each sits in a valley of the
 * bottom channel.
 */
const LAYOUT = [
  { kind: 'no', glyph: '✕', color: 'var(--cls-no)', column: 'L' },
  { kind: 'again', glyph: '↻', color: 'var(--cls-again)', column: 'B' },
  { kind: 'yes', glyph: '✓', color: 'var(--cls-yes)', column: 'R' },
];

/** Which columns a row's slot runs through. */
export function rowColumns(row) {
  return row === 0 ? ['A', 'B', 'C'] : COLUMNS;
}

/** True where the slot is at its highest — where a ball has to choose. */
export function isPeak(row, col) {
  const inner = col === 'A' || col === 'C';
  return row % 2 === 1 ? inner : !inner;
}

/**
 * Every way down from one row to the next: a straight hole, or a hairpin.
 * layout.js draws exactly these, and the tests check the walk uses nothing else.
 *
 * @returns {{row:number, col:string, kind:'drop'|'hairpin'}[]}
 */
export function classicLinks() {
  const links = [];
  for (let row = 0; row < BOTTOM_ROW; row++) {
    if (row % 2 === 0) {
      links.push({ row, col: 'A', kind: 'drop' }, { row, col: 'C', kind: 'drop' });
    } else {
      links.push(
        { row, col: 'L', kind: 'hairpin' },
        { row, col: 'B', kind: 'drop' },
        { row, col: 'R', kind: 'hairpin' },
      );
    }
  }
  return links;
}

export function classicBins() {
  return LAYOUT.map((entry) => ({ ...entry, optionIndex: -1 }));
}

/**
 * Roll one ball through the maze.
 *
 * `stops` is every column the ball passes, in order, so the animation can
 * follow the very slots this function walked. `forks` marks the stops where a
 * bit was spent — the peaks — which is where the replay pauses.
 *
 * Bit 1 always means "roll right".
 *
 * @param {() => 0|1} nextBit
 * @returns {{bits:(0|1)[], stops:{row:number,col:string}[], forks:number[], pocket:string}}
 */
export function classicWalk(nextBit) {
  const bits = [];
  const stops = [];
  const forks = [];

  const visit = (row, col) => stops.push({ row, col });
  const choose = () => {
    forks.push(stops.length - 1);
    const bit = nextBit() ? 1 : 0;
    bits.push(bit);
    return bit;
  };

  // In at the top: the centre of the top slot is a peak.
  visit(0, 'B');
  let side = choose() ? 'C' : 'A';
  visit(0, side);
  visit(1, side);

  for (let pair = 0; pair < CLASSIC_PAIRS; pair++) {
    const upper = 1 + pair * 2; // A and C are peaks here
    const lower = upper + 1;    // and valleys here
    const right = choose();
    const outward = side === 'A' ? right === 0 : right === 1;

    if (outward) {
      // Off towards the edge, round the hairpin, and back to the same column.
      const edge = side === 'A' ? 'L' : 'R';
      visit(upper, edge);
      visit(lower, edge);
      visit(lower, side);
    } else {
      // In to the centre, down its hole, and off the peak to either side.
      visit(upper, 'B');
      visit(lower, 'B');
      side = choose() ? 'C' : 'A';
      visit(lower, side);
    }
    visit(lower + 1, side);
  }

  // The bottom channel: off the last peak into a pocket.
  const right = choose();
  const pocket = side === 'A' ? (right ? 'B' : 'L') : (right ? 'R' : 'B');
  visit(BOTTOM_ROW, pocket);

  return { bits, stops, forks, pocket };
}

/**
 * Drop one ball down the classic board.
 *
 * @param {{nextBit:() => 0|1}} [bitSource] injectable for tests
 */
export function classicDrop(bitSource = defaultBitSource) {
  const walk = classicWalk(() => bitSource.nextBit());
  const binIndex = LAYOUT.findIndex((entry) => entry.column === walk.pocket);
  const bin = classicBins()[binIndex];

  return {
    ...walk,
    binIndex,
    bin,
    // The app treats "land again" the same way whichever board produced it.
    isRetry: bin.kind === 'again',
    optionIndex: -1,
  };
}

/**
 * Exact pocket probabilities, by enumerating every bit string long enough for
 * the longest possible walk. A walk that only needs n bits is reached by
 * 2^(max − n) of those strings — exactly its probability times 2^max — so a
 * plain count is exact, not an estimate.
 */
let cached = null;
export function classicProbabilities() {
  if (cached) return cached;

  const total = 2 ** CLASSIC_MAX_FORKS;
  const counts = new Map(LAYOUT.map((entry) => [entry.column, 0]));

  for (let mask = 0; mask < total; mask++) {
    let i = 0;
    const { pocket } = classicWalk(() => (mask >> i++) & 1);
    counts.set(pocket, counts.get(pocket) + 1);
  }

  const bins = classicBins().map((bin) => ({
    kind: bin.kind,
    glyph: bin.glyph,
    color: bin.color,
    p: counts.get(bin.column) / total,
  }));

  cached = { bins, rows: 2 * CLASSIC_PAIRS, pairs: CLASSIC_PAIRS };
  return cached;
}
