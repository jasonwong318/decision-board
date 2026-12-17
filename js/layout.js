/**
 * Pure geometry for both boards: node positions, groove paths, and the exact
 * polyline a ball travels along.
 *
 * The renderer draws these paths and the animator walks the same points, so a
 * ball can never drift off the groove it is supposed to be in.
 *
 * No DOM here — render.js draws it, animate.js walks it.
 */

import { shapeFor, binsFor, slotForExit, swapBits, weaveSwaps } from './tree.js';
import {
  BOTTOM_ROW, CLASSIC_ROWS, rowColumns, isPeak, classicLinks, classicBins,
} from './classic.js';

/* =============================================================== evolved */

/**
 * Portrait, not square: the descent is the ceremony, so the board is given the
 * room to make it feel like one.
 */
export const VIEW = { w: 1000, h: 1240 };

export const PANEL = { x: 10, y: 10, w: 980, h: 1220, r: 44 };

const PAD = 40;          // board edge -> playable area
const ENTRY_Y = 172;     // where the ball is released
const FIRST_ROW_Y = 246; // the single top fork
const LAST_ROW_Y = 636;  // the bottom row of forks
/**
 * The crossing bands, one per swap in the weave. They get a good share of the
 * board between them: crossings squeezed into a strip read as a tangle, given
 * room they read as a weave.
 */
const WEAVE_TOP = 664;
const WEAVE_BOTTOM = 966;
const WEAVE_GAP = 22;    // breathing room between one band and the next
/** Each crossing strand leaves and arrives straight down, over this much height. */
const WEAVE_STUB = 15;
/** And turns into its diagonal on a fillet this tight. */
const WEAVE_FILLET = 13;
/** The landing cups: open at the top, the letter set into the panel below. */
const CUP_TOP = 996;
const CUP_BOTTOM = 1112;
const LABEL_Y = 1170;

/** Points per curve when a groove is turned into something a ball can walk. */
const CURVE_SAMPLES = 28;

const INNER_W = VIEW.w - PAD * 2;

/**
 * Channel width has to shrink as the board gets denser, or neighbouring
 * channels would run together into one band — exactly the merging this board
 * exists to avoid. The channels here are fine inlaid lines rather than troughs:
 * the pearl rides along the top of them.
 */
function grooveMetrics(exits) {
  const spacing = INNER_W / exits;
  const groove = Math.min(18, spacing * 0.34);
  return { groove, floor: groove * 0.56, ballR: Math.max(8, Math.min(11, spacing * 0.19)) };
}

/** Centre x of node `index` on `level` (level L has 2^L nodes). */
function nodeX(level, index) {
  return PAD + ((index + 0.5) * INNER_W) / 2 ** level;
}

/**
 * Vertical gap for each level transition.
 *
 * Early levels fan out much further sideways than late ones, so a constant row
 * height makes the top forks look like flat wide arcs. Weighting the gaps by the
 * square root of the horizontal travel keeps every fork at a similar slope.
 */
function rowGaps(depth) {
  const weights = [];
  for (let level = 0; level < depth; level++) {
    weights.push(Math.sqrt(INNER_W / 2 ** (level + 2)));
  }
  const total = weights.reduce((a, b) => a + b, 0);
  const span = LAST_ROW_Y - FIRST_ROW_Y;
  return weights.map((w) => (span * w) / total);
}

/** y of each fork row, length depth + 1. */
function rowYs(depth) {
  const gaps = rowGaps(depth);
  const ys = [FIRST_ROW_Y];
  for (const gap of gaps) ys.push(ys[ys.length - 1] + gap);
  return ys;
}

/**
 * One band per swap: where it sits, and where every channel enters and leaves.
 *
 * `before[i]` is the position channel i occupies entering the band and
 * `after[i]` where it leaves; both are indexed by the *original exit*, so a
 * single strand can be followed straight down through every band.
 *
 * Each band is given exactly the height that puts its diagonals at one shared
 * angle, so every crossing strand on the board is parallel to every other
 * strand going the same way. That is the difference between a lattice and a
 * tangle: two families of parallel lines read as woven, lines at a dozen
 * different angles read as knotted.
 */
function weaveBands(depth) {
  const swaps = weaveSwaps(depth);
  const exits = 2 ** depth;
  const spacing = INNER_W / exits;
  const reach = swaps.map(([i, j]) => (2 ** Math.max(i, j) - 2 ** Math.min(i, j)) * spacing);
  const free = WEAVE_BOTTOM - WEAVE_TOP - WEAVE_GAP * (swaps.length - 1) - 2 * WEAVE_STUB * swaps.length;
  const run = free / reach.reduce((a, b) => a + b, 0); // vertical units per unit of travel

  let positions = Array.from({ length: exits }, (_, exit) => exit);
  let top = WEAVE_TOP;
  return swaps.map(([i, j], band) => {
    const before = positions;
    const after = positions.map((p) => swapBits(p, i, j));
    positions = after;
    const height = 2 * WEAVE_STUB + reach[band] * run;
    const out = { before, after, top, bottom: top + height };
    top += height + WEAVE_GAP;
    return out;
  });
}

/**
 * A crossing strand: straight down, a straight diagonal, straight down again,
 * with the two bends rounded on a fillet. Returned both as path data and as the
 * points a ball walks, built from the same corners.
 */
function weaveStrand(x0, y0, x1, y1) {
  if (x0 === x1) {
    const corners = [{ x: x0, y: y0 }, { x: x1, y: y1 }];
    return { d: line(x0, y0, x1, y1), corners, points: () => corners };
  }
  const corners = [
    { x: x0, y: y0 },
    { x: x0, y: y0 + WEAVE_STUB },
    { x: x1, y: y1 - WEAVE_STUB },
    { x: x1, y: y1 },
  ];
  return { ...filleted(corners, WEAVE_FILLET), corners };
}

function segmentHit(p, q, r, s) {
  const d = (q.x - p.x) * (s.y - r.y) - (q.y - p.y) * (s.x - r.x);
  if (Math.abs(d) < 1e-9) return null;
  const t = ((r.x - p.x) * (s.y - r.y) - (r.y - p.y) * (s.x - r.x)) / d;
  const u = ((r.x - p.x) * (q.y - p.y) - (r.y - p.y) * (q.x - p.x)) / d;
  if (t <= 1e-6 || t >= 1 - 1e-6 || u <= 1e-6 || u >= 1 - 1e-6) return null;
  return { x: p.x + t * (q.x - p.x), y: p.y + t * (q.y - p.y) };
}

/**
 * Every crossing in the weave, and which strand goes over at each.
 *
 * A painter's order cannot weave: whatever is drawn last is on top everywhere,
 * so one family of strands lies over the other like two sheets. Real cloth
 * alternates — over one, under the next — and for strands crossing a band that
 * is always possible (the regions they cut the band into can be coloured like a
 * chessboard, and the colour decides each crossing). Rather than find those
 * regions, this solves the same thing directly: consecutive crossings along any
 * strand must disagree, which is a two-colouring of the crossings, done by
 * breadth-first search.
 *
 * @returns {{x:number, y:number, over:number, under:number}[]} strand indices
 */
function weaveCrossings(strands) {
  const crossings = [];
  for (let a = 0; a < strands.length; a++) {
    for (let b = a + 1; b < strands.length; b++) {
      if (strands[a].band !== strands[b].band) continue;
      const ca = strands[a].corners;
      const cb = strands[b].corners;
      for (let i = 0; i < ca.length - 1; i++) {
        for (let j = 0; j < cb.length - 1; j++) {
          const hit = segmentHit(ca[i], ca[i + 1], cb[j], cb[j + 1]);
          if (hit) crossings.push({ ...hit, a, b, dirA: unit(ca[i], ca[i + 1]), dirB: unit(cb[j], cb[j + 1]) });
        }
      }
    }
  }

  // Each strand's crossings, top to bottom.
  const along = strands.map(() => []);
  crossings.forEach((c, i) => { along[c.a].push(i); along[c.b].push(i); });
  for (const list of along) list.sort((i, j) => crossings[i].y - crossings[j].y);

  // v = 1 means strand `a` is over. Along strand s, "s is over" is v when s is
  // `a` and !v when s is `b`, and it has to flip from one crossing to the next.
  const edges = crossings.map(() => []);
  along.forEach((list, s) => {
    for (let k = 0; k + 1 < list.length; k++) {
      const [i, j] = [list[k], list[k + 1]];
      const flip = (crossings[i].a === s ? 0 : 1) ^ (crossings[j].a === s ? 0 : 1);
      edges[i].push([j, 1 ^ flip]);
      edges[j].push([i, 1 ^ flip]);
    }
  });

  const value = crossings.map(() => -1);
  for (let start = 0; start < crossings.length; start++) {
    if (value[start] !== -1) continue;
    value[start] = 1;
    const queue = [start];
    while (queue.length) {
      const i = queue.shift();
      for (const [j, parity] of edges[i]) {
        if (value[j] === -1) {
          value[j] = value[i] ^ parity;
          queue.push(j);
        }
      }
    }
  }

  return crossings.map((c, i) => ({
    x: c.x,
    y: c.y,
    over: value[i] ? c.a : c.b,
    under: value[i] ? c.b : c.a,
    // Which way the strand underneath runs here: the bridge is cut along it.
    underDir: value[i] ? c.dirB : c.dirA,
  }));
}

function unit(p, q) {
  const len = Math.hypot(q.x - p.x, q.y - p.y);
  return { x: (q.x - p.x) / len, y: (q.y - p.y) / len };
}

/** A polyline with every interior corner rounded by a quadratic fillet. */
function filleted(corners, radius) {
  const f = (n) => n.toFixed(2);
  const parts = [`M ${f(corners[0].x)} ${f(corners[0].y)}`];
  const points = [corners[0]];

  for (let i = 1; i < corners.length - 1; i++) {
    const [a, b, c] = [corners[i - 1], corners[i], corners[i + 1]];
    const lin = Math.hypot(b.x - a.x, b.y - a.y);
    const lout = Math.hypot(c.x - b.x, c.y - b.y);
    const cut = Math.min(radius, lin / 2, lout / 2);
    const p = { x: b.x + ((a.x - b.x) / lin) * cut, y: b.y + ((a.y - b.y) / lin) * cut };
    const q = { x: b.x + ((c.x - b.x) / lout) * cut, y: b.y + ((c.y - b.y) / lout) * cut };
    parts.push(`L ${f(p.x)} ${f(p.y)} Q ${f(b.x)} ${f(b.y)} ${f(q.x)} ${f(q.y)}`);
    for (let s = 0; s <= 8; s++) {
      const t = s / 8;
      const u = 1 - t;
      points.push({
        x: u * u * p.x + 2 * u * t * b.x + t * t * q.x,
        y: u * u * p.y + 2 * u * t * b.y + t * t * q.y,
      });
    }
  }

  const last = corners[corners.length - 1];
  parts.push(`L ${f(last.x)} ${f(last.y)}`);
  points.push(last);
  return { d: parts.join(' '), points: () => points };
}

/**
 * A groove from one node to another, as a smooth S: it leaves straight down and
 * arrives straight down, so two siblings part from their node like the two
 * halves of a wishbone and every node is a clean vertical through its stud.
 */
function sCurve(x0, y0, x1, y1) {
  const ym = (y0 + y1) / 2;
  return {
    d: `M ${x0.toFixed(2)} ${y0.toFixed(2)} C ${x0.toFixed(2)} ${ym.toFixed(2)} `
      + `${x1.toFixed(2)} ${ym.toFixed(2)} ${x1.toFixed(2)} ${y1.toFixed(2)}`,
    points: () => sampleCubic(x0, y0, x0, ym, x1, ym, x1, y1),
  };
}

function sampleCubic(x0, y0, x1, y1, x2, y2, x3, y3) {
  const out = [];
  for (let i = 0; i <= CURVE_SAMPLES; i++) {
    const t = i / CURVE_SAMPLES;
    const u = 1 - t;
    out.push({
      x: u * u * u * x0 + 3 * u * u * t * x1 + 3 * u * t * t * x2 + t * t * t * x3,
      y: u * u * u * y0 + 3 * u * u * t * y1 + 3 * u * t * t * y2 + t * t * t * y3,
    });
  }
  return out;
}

const line = (x0, y0, x1, y1) => `M ${x0.toFixed(2)} ${y0.toFixed(2)} L ${x1.toFixed(2)} ${y1.toFixed(2)}`;

/**
 * Build every drawable piece of the evolved board for a given option count.
 *
 * @param {number} k
 */
export function buildLayout(k) {
  const { depth, exits } = shapeFor(k);
  const ys = rowYs(depth);
  const centre = PAD + INNER_W / 2;

  const segments = [line(centre, ENTRY_Y, centre, ys[0])];
  const pegs = [];

  for (let level = 0; level < depth; level++) {
    for (let index = 0; index < 2 ** level; index++) {
      const x = nodeX(level, index);
      pegs.push({ x, y: ys[level] });
      for (const child of [index * 2, index * 2 + 1]) {
        segments.push(sCurve(x, ys[level], nodeX(level + 1, child), ys[level + 1]).d);
      }
    }
  }

  // Short drop out of the last fork row into the first crossing band.
  for (let exit = 0; exit < exits; exit++) {
    const x = nodeX(depth, exit);
    segments.push(line(x, ys[depth], x, WEAVE_TOP));
  }

  // The crossing bands. Each strand is kept separate so the renderer can decide
  // what passes over what; `band` lets it alternate the answer per band rather
  // than laying every leftward strand under every rightward one.
  const bands = weaveBands(depth);
  const weave = [];
  for (const [band, span] of bands.entries()) {
    for (let index = 0; index < exits; index++) {
      const from = nodeX(depth, span.before[index]);
      const to = nodeX(depth, span.after[index]);
      const strand = weaveStrand(from, span.top, to, span.bottom);
      weave.push({ band, index, dx: to - from, d: strand.d, corners: strand.corners });
    }
    // Between two bands every strand runs straight down for a moment.
    const next = bands[band + 1];
    if (next) {
      for (let slot = 0; slot < exits; slot++) {
        const x = nodeX(depth, slot);
        segments.push(line(x, span.bottom, x, next.top));
      }
    }
  }

  // Landing slot down into its cup.
  for (let slot = 0; slot < exits; slot++) {
    const x = nodeX(depth, slot);
    segments.push(line(x, WEAVE_BOTTOM, x, CUP_TOP + 10));
  }

  const slotWidth = INNER_W / exits;
  const bins = binsFor(k).map((bin, i) => ({
    ...bin,
    index: i,
    x: PAD + bin.slotStart * slotWidth,
    width: bin.slotCount * slotWidth,
    y: CUP_TOP,
    height: CUP_BOTTOM - CUP_TOP,
    labelY: LABEL_Y,
  }));

  return {
    view: VIEW,
    panel: PANEL,
    depth,
    exits,
    ys,
    channelPath: segments.join(' '),
    weave,
    crossings: weaveCrossings(weave),
    pegs,
    bins,
    entry: { x: centre, y: ENTRY_Y },
    weaveTop: WEAVE_TOP,
    weaveBottom: WEAVE_BOTTOM,
    ...grooveMetrics(exits),
  };
}

/**
 * The exact route this ball takes, as a list of stages. Each stage is a
 * polyline; the animator eases through them one at a time so the ball visibly
 * hesitates at every fork.
 *
 * `pegs[i]` is the index — into the flat `layout.pegs` array — of the peg the
 * ball reaches at the end of stage `i`, or -1 where there is no fork. The
 * renderer uses it to make each stud flash as the ball commits to it.
 *
 * @param {number} k
 * @param {(0|1)[]} bits one per fork, 0 = left
 */
export function ballRoute(k, bits) {
  const { depth } = shapeFor(k);
  const ys = rowYs(depth);
  const centre = PAD + INNER_W / 2;

  // Pegs are emitted level by level, so level L occupies 2^L slots starting
  // at 2^L - 1. Stage 0 lands the ball on the single peg of level 0.
  const pegIndex = (level, index) => 2 ** level - 1 + index;

  const stages = [[{ x: centre, y: ENTRY_Y }, { x: centre, y: ys[0] }]];
  const pegs = [pegIndex(0, 0)];
  const kinds = ['entry'];

  let index = 0;
  for (let level = 0; level < depth; level++) {
    const x = nodeX(level, index);
    index = index * 2 + bits[level];
    stages.push(sCurve(x, ys[level], nodeX(level + 1, index), ys[level + 1]).points());
    pegs.push(level + 1 < depth ? pegIndex(level + 1, index) : -1);
    kinds.push('fork');
  }

  // Out of the forks and down through every crossing band. Each band is its own
  // stage, because each one is a place where the answer could still change.
  const exitX = nodeX(depth, index);
  stages.push([{ x: exitX, y: ys[depth] }, { x: exitX, y: WEAVE_TOP }]);
  pegs.push(-1);
  kinds.push('approach');

  // Both arrays are indexed by the original exit, so this ball is simply
  // `index` in every band — no searching for where it ended up.
  const bands = weaveBands(depth);
  for (const [band, span] of bands.entries()) {
    const from = nodeX(depth, span.before[index]);
    const to = nodeX(depth, span.after[index]);
    const points = weaveStrand(from, span.top, to, span.bottom).points();
    const next = bands[band + 1];
    if (next) points.push({ x: to, y: next.top });
    stages.push(points);
    pegs.push(-1);
    kinds.push('weave');
  }

  const slotX = nodeX(depth, slotForExit(index, depth));

  // The pearl comes to rest on the floor of its cup.
  const rest = { x: slotX, y: CUP_BOTTOM - 6 - grooveMetrics(2 ** depth).ballR };
  stages.push([{ x: slotX, y: WEAVE_BOTTOM }, rest]);
  pegs.push(-1);
  kinds.push('fall');

  return { stages, pegs, kinds, rest };
}

/* =============================================================== classic */

/**
 * The classic board is square, because the object is: a 40 × 40 panel.
 *
 * Every number below was read off a photograph of the panel and scaled to a
 * 1000-unit square: five columns about a fifth of the board apart, twelve rows
 * on an even pitch, and a tilt of roughly one part in twenty along each slot.
 */
export const CLASSIC_VIEW = { w: 1000, h: 1000 };
export const CLASSIC_PANEL = { x: 16, y: 16, w: 968, h: 968, r: 10 };

const CX = { L: 96, A: 298, B: 500, C: 702, R: 904 };
const C_ENTRY_Y = 62;   // the loading pill above the top slot
const C_TOP_Y = 112;    // centreline of row 0
const C_GAP = 54;       // row pitch
const C_TILT = 10;      // how far a peak sits above its row, and a valley below
/** A hairpin turns from a valley into the peak below it: half that drop. */
const C_BEND = (C_GAP - 2 * C_TILT) / 2;
const C_GROOVE = 18;
const C_BALL_R = 7.5;
const C_MARK_Y = 906;

/** Pocket shapes: the outer two taper into the channel on one side only. */
const C_POCKETS = {
  L: { w: 88, h: 42, taper: 'right' },
  B: { w: 98, h: 40, taper: 'both' },
  R: { w: 88, h: 42, taper: 'left' },
};

function cPoint(row, col) {
  return { x: CX[col], y: C_TOP_Y + row * C_GAP + (isPeak(row, col) ? -C_TILT : C_TILT) };
}

const cLine = (a, b) => line(a.x, a.y, b.x, b.y);

/** Round a hairpin: a half circle bulging out past the edge column. */
function hairpinPoints(row, col) {
  const top = cPoint(row, col);
  const sign = col === 'L' ? -1 : 1;
  const points = [];
  for (let i = 1; i <= CURVE_SAMPLES; i++) {
    const t = (i / CURVE_SAMPLES) * Math.PI;
    points.push({
      x: top.x + sign * C_BEND * Math.sin(t),
      y: top.y + C_BEND - C_BEND * Math.cos(t),
    });
  }
  return points;
}

function hairpinPath(row, col) {
  const a = cPoint(row, col);
  const b = cPoint(row + 1, col);
  // sweep 0 bulges left of a downward stroke, 1 bulges right.
  const sweep = col === 'L' ? 0 : 1;
  return `M ${a.x} ${a.y} A ${C_BEND} ${C_BEND} 0 0 ${sweep} ${b.x} ${b.y}`;
}

function classicGrooves() {
  const segments = [];

  // Every row is one continuous zigzag slot through its columns.
  for (let row = 0; row < CLASSIC_ROWS; row++) {
    const points = rowColumns(row).map((col) => cPoint(row, col));
    segments.push(points
      .map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x} ${p.y}`)
      .join(' '));
  }

  // The ways down: straight holes, and the hairpin bends at either edge.
  for (const link of classicLinks()) {
    segments.push(link.kind === 'hairpin'
      ? hairpinPath(link.row, link.col)
      : cLine(cPoint(link.row, link.col), cPoint(link.row + 1, link.col)));
  }

  // The stem from the loading pill into the top slot.
  segments.push(line(CX.B, C_ENTRY_Y, CX.B, cPoint(0, 'B').y));

  return segments.join(' ');
}

export function buildClassicLayout() {
  const bins = classicBins().map((bin, index) => {
    const at = cPoint(BOTTOM_ROW, bin.column);
    return { ...bin, index, x: at.x, y: at.y, markY: C_MARK_Y, pocket: C_POCKETS[bin.column] };
  });

  return {
    view: CLASSIC_VIEW,
    panel: CLASSIC_PANEL,
    channelPath: classicGrooves(),
    pegs: [],
    bins,
    entry: { x: CX.B, y: C_ENTRY_Y },
    entryPill: { x: CX.B, y: C_ENTRY_Y, w: 66, h: 26 },
    wordmark: { x: CX.R + 14, y: 90 },
    groove: C_GROOVE,
    floor: C_GROOVE * 0.68,
    ballR: C_BALL_R,
  };
}

/**
 * The classic ball's route, built from the very stops classicWalk() took.
 *
 * Stages end on the peaks, where a bit was spent, so the replay pauses exactly
 * where the ball had a choice and nowhere else. A stage can be a short roll and
 * a drop, or the long way round a hairpin; the animator times each by length.
 *
 * @param {{stops:{row:number,col:string}[], forks:number[]}} walk
 */
export function classicRoute({ stops, forks }) {
  const entry = { x: CX.B, y: C_ENTRY_Y };
  const stages = [[entry, cPoint(stops[0].row, stops[0].col)]];
  const kinds = ['entry'];
  const forkAt = new Set(forks);

  let current = [cPoint(stops[0].row, stops[0].col)];
  for (let i = 1; i < stops.length; i++) {
    const a = stops[i - 1];
    const b = stops[i];
    const turning = b.row === a.row + 1 && (a.col === 'L' || a.col === 'R');
    if (turning) current.push(...hairpinPoints(a.row, a.col));
    else current.push(cPoint(b.row, b.col));

    if (forkAt.has(i)) {
      stages.push(current);
      kinds.push('roll');
      current = [cPoint(b.row, b.col)];
    }
  }

  // The last roll ends in a pocket, sitting on the floor of the cut.
  const last = stops[stops.length - 1];
  const rest = cPoint(last.row, last.col);
  stages.push(current);
  kinds.push('fall');

  return { stages, pegs: stages.map(() => -1), kinds, rest };
}
