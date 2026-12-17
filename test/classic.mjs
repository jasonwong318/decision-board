/**
 * Verification for the classic board.
 *
 *   node test/classic.mjs
 *
 * This is the mirror image of test/fairness.mjs. There the claim is that the
 * board is fair; here the claim is that it is *biased in exactly the documented
 * way* — the photographed toy's maze, reproduced rather than corrected.
 *
 * Part 1 is a proof. It checks that the walk only ever moves along slots the
 * board actually draws and only ever rolls downhill, then enumerates every bit
 * string long enough for the longest possible walk. A walk that consumes n bits
 * is reached by 2^(max − n) of those strings — exactly its probability times
 * 2^max — so the counts are exact probabilities, not estimates.
 *
 * Part 2 drives the real classicDrop() through the real crypto bit source and
 * chi-square tests the result against those probabilities.
 */

import {
  COLUMNS, CLASSIC_PAIRS, CLASSIC_ROWS, BOTTOM_ROW, CLASSIC_MAX_FORKS,
  rowColumns, isPeak, classicLinks, classicBins, classicWalk, classicDrop, classicProbabilities,
} from '../js/classic.js';
import { probabilities } from '../js/tree.js';

let failures = 0;

function check(label, condition, detail = '') {
  const status = condition ? 'PASS' : 'FAIL';
  if (!condition) failures++;
  console.log(`  [${status}] ${label}${detail ? ` — ${detail}` : ''}`);
}

/* ---------------------------------------------------------------- part 1 */

console.log('=== Part 1: the maze, and every path through it ===\n');

check(
  `the panel has ${CLASSIC_PAIRS} hairpins a side and ${CLASSIC_ROWS} rows of slots`,
  CLASSIC_PAIRS === 6 && CLASSIC_ROWS === 14,
);

const links = classicLinks();
const linkAt = new Map(links.map((l) => [`${l.row}:${l.col}`, l.kind]));

// Every hole sits in a valley — that is what makes the tilt a decision machine.
check(
  'every way down starts from a valley and lands on a peak',
  links.every((l) => !isPeak(l.row, l.col) && isPeak(l.row + 1, l.col)),
);
check(
  'hairpins are only ever at the edges, holes only ever inside',
  links.every((l) => (l.kind === 'hairpin') === (l.col === 'L' || l.col === 'R')),
);

const pockets = classicBins().map((bin) => bin.column);
check(
  'the three pockets sit in valleys of the bottom channel',
  pockets.every((col) => !isPeak(BOTTOM_ROW, col)),
  pockets.join(' / '),
);

const total = 2 ** CLASSIC_MAX_FORKS;
const counts = new Map(pockets.map((col) => [col, 0]));
const routesTo = new Map(); // "row:col" -> distinct consumed bit prefixes reaching it
let illegal = 0;
let uphill = 0;
let undecided = 0;
let shortest = Infinity;
let longest = 0;

for (let mask = 0; mask < total; mask++) {
  let i = 0;
  const walk = classicWalk(() => (mask >> i++) & 1);
  counts.set(walk.pocket, counts.get(walk.pocket) + 1);
  shortest = Math.min(shortest, walk.bits.length);
  longest = Math.max(longest, walk.bits.length);

  // Only count each distinct walk once for the merging check.
  if (mask < 2 ** walk.bits.length) {
    for (const [k, stop] of walk.stops.entries()) {
      const key = `${stop.row}:${stop.col}`;
      if (!routesTo.has(key)) routesTo.set(key, new Set());
      routesTo.get(key).add(walk.bits.slice(0, walk.forks.filter((f) => f < k).length).join(''));
    }
  }

  for (let k = 1; k < walk.stops.length; k++) {
    const a = walk.stops[k - 1];
    const b = walk.stops[k];
    const sameRow = a.row === b.row;
    const step = Math.abs(COLUMNS.indexOf(a.col) - COLUMNS.indexOf(b.col));
    const along = sameRow && step === 1 && rowColumns(a.row).includes(b.col);
    const down = b.row === a.row + 1 && a.col === b.col && linkAt.has(`${a.row}:${a.col}`);
    if (!along && !down) illegal++;
    // Rolling along a row has to go from a peak to the valley beside it.
    if (along && !(isPeak(a.row, a.col) && !isPeak(b.row, b.col))) uphill++;
  }
  // Every choice is made on a peak.
  if (walk.forks.some((f) => !isPeak(walk.stops[f].row, walk.stops[f].col))) undecided++;
}

check('every move follows a slot or hole that the board draws', illegal === 0, `${illegal} illegal moves`);
check('the ball only ever rolls downhill along a row', uphill === 0, `${uphill} uphill rolls`);
check('every fork is taken on a peak', undecided === 0);
check(
  `a ball meets between ${2 + CLASSIC_PAIRS} and ${CLASSIC_MAX_FORKS} forks`,
  shortest === 2 + CLASSIC_PAIRS && longest === CLASSIC_MAX_FORKS,
  `${shortest}–${longest}`,
);

// The defining property: unlike the evolved board, distinct paths share a hole.
const lastDrops = ['A', 'C'].map((col) => routesTo.get(`${BOTTOM_ROW}:${col}`)?.size ?? 0);
check(
  'channels merge — many distinct routes arrive at each last drop',
  lastDrops.every((n) => n > 1),
  `${lastDrops.join(' and ')} routes`,
);

const p = Object.fromEntries([...counts].map(([col, n]) => [col, n / total]));
check(
  'pocket probabilities sum to 1',
  Math.abs(p.L + p.B + p.R - 1) < 1e-12,
);
check('the board is symmetric between yes and no', p.L === p.R, `${p.L * 100}% each`);
check('the middle pocket takes exactly half of every drop', p.B === 0.5, `${p.B * 100}%`);
check(
  'the panel reports the same numbers',
  classicProbabilities().bins.map((b) => b.p).join() === [p.L, p.B, p.R].join(),
);

// What the fairness panel claims when it compares the two boards.
const evolvedRetry = probabilities(2).retry;
check(
  'the evolved board keeps the same three outcomes far tighter',
  evolvedRetry < p.B,
  `evolved retry ${(evolvedRetry * 100).toFixed(2)}% vs classic ${(p.B * 100).toFixed(2)}%`,
);

console.log('\n  pocket odds:');
for (const bin of classicProbabilities().bins) {
  console.log(`    ${bin.glyph} ${bin.kind.padEnd(6)} ${(bin.p * 100).toFixed(3)}%`);
}

/* ---------------------------------------------------------------- part 2 */

const TRIALS = 500_000;
console.log(`\n=== Part 2: ${TRIALS.toLocaleString()} real draws through classicDrop() ===\n`);

const bins = classicBins();
const observed = new Array(bins.length).fill(0);
for (let i = 0; i < TRIALS; i++) observed[classicDrop().binIndex]++;

/**
 * Critical value at p = 1e-5, not the usual 0.001: this runs on every push, so a
 * correct implementation failing one run in a thousand is not an acceptable
 * gate. A genuine error in the mapping puts chi-square in the hundreds.
 */
const CRITICAL_DF2 = 23.03;
const expected = classicProbabilities().bins.map((bin) => TRIALS * bin.p);
const chi2 = observed.reduce((sum, count, i) => sum + (count - expected[i]) ** 2 / expected[i], 0);

console.log(
  `  observed  ${bins.map((b, i) => `${b.glyph} ${(observed[i] / TRIALS * 100).toFixed(2)}%`).join('   ')}`,
);
check(
  `pocket distribution matches the maze (chi2 ${chi2.toFixed(2)} < ${CRITICAL_DF2}, df 2)`,
  chi2 < CRITICAL_DF2,
);

console.log(
  failures === 0
    ? '\nAll classic-board checks passed.\n'
    : `\n${failures} check(s) FAILED.\n`,
);
process.exit(failures === 0 ? 0 : 1);
