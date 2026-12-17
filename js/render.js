/**
 * Draws a board into an <svg>.
 *
 * Two boards live here, and they are drawn as two different objects.
 *
 * The evolved board is an instrument: black lacquer (or porcelain, in Ivory)
 * with fine channels inlaid in gold, a stud at every fork, a pearl for a ball,
 * and a faint sunburst radiating from the release point the way the finish on a
 * watch dial does. Everything on it is a hairline; the pearl is the only solid,
 * luminous thing, which is the point.
 *
 * The classic board is the toy: a red panel with its maze milled through to a
 * grey plate, three pockets at the foot, and its marks painted on.
 *
 * Every colour is a CSS custom property, including gradient stops, so a theme
 * swap recuts the material without this file knowing about either theme.
 */

import { buildLayout, buildClassicLayout } from './layout.js';
import { RETRY_BIN } from './tree.js';
import { OPTION_COLORS, RETRY_COLOR } from './state.js';

const NS = 'http://www.w3.org/2000/svg';

function el(name, attrs = {}) {
  const node = document.createElementNS(NS, name);
  for (const [key, value] of Object.entries(attrs)) {
    if (value !== null && value !== undefined) node.setAttribute(key, String(value));
  }
  return node;
}

/** Classic bins carry their own glyph and colour; evolved bins derive theirs. */
export function binLetter(bin) {
  if (bin.glyph) return bin.glyph;
  return bin.kind === RETRY_BIN ? '↻' : String.fromCharCode(65 + bin.optionIndex);
}

export function binColor(bin) {
  if (bin.color) return bin.color;
  return bin.kind === RETRY_BIN ? RETRY_COLOR : OPTION_COLORS[bin.optionIndex % OPTION_COLORS.length];
}

/** Gradient stops carry var() so a theme swap restyles the material for free. */
function gradient(type, id, attrs, stops) {
  const node = el(type, { id, ...attrs });
  for (const [offset, color, opacity] of stops) {
    node.append(el('stop', { offset, 'stop-color': color, 'stop-opacity': opacity }));
  }
  return node;
}

function defs(panel) {
  const node = el('defs');

  // In user space, so a bridge in the weave painted with the same gradient
  // matches the lacquer under it exactly, wherever on the board it falls.
  node.append(gradient('linearGradient', 'db-panel', {
    gradientUnits: 'userSpaceOnUse', x1: 0, y1: panel.y, x2: 0, y2: panel.y + panel.h,
  }, [
    [0, 'var(--panel-top)'],
    [1, 'var(--panel-bottom)'],
  ]));

  node.append(gradient('radialGradient', 'db-glow', {
    gradientUnits: 'userSpaceOnUse', cx: 500, cy: 150, r: 560,
  }, [
    [0, 'var(--panel-glow)', 1],
    [1, 'var(--panel-glow)', 0],
  ]));

  // The cups are open at the top, so their wells fade in rather than start on a line.
  node.append(gradient('linearGradient', 'db-well', { x1: 0, y1: 0, x2: 0, y2: 1 }, [
    [0, 'var(--well)', 0],
    [0.55, 'var(--well)', 0.7],
    [1, 'var(--well)', 0.95],
  ]));

  node.append(gradient('linearGradient', 'db-cup-fill', { x1: 0, y1: 0, x2: 0, y2: 1 }, [
    [0, 'currentColor', 0],
    [1, 'currentColor', 0.42],
  ]));

  // Light lands top-left on every turned part, so studs and ball agree.
  node.append(gradient('radialGradient', 'db-peg', { cx: '36%', cy: '30%', r: '78%' }, [
    [0, 'var(--peg-hi)'],
    [0.5, 'var(--peg)'],
    [1, 'var(--peg-lo)'],
  ]));

  node.append(gradient('radialGradient', 'db-ball', { cx: '36%', cy: '30%', r: '80%' }, [
    [0, 'var(--ball-hi)'],
    [0.42, 'var(--ball)'],
    [0.86, 'var(--ball-lo)'],
    [1, 'var(--ball-edge)'],
  ]));

  // A pearl's orient: a faint second colour pooling on the side away from the light.
  node.append(gradient('radialGradient', 'db-iris', { cx: '70%', cy: '76%', r: '62%' }, [
    [0, 'var(--ball-iris)', 0.55],
    [1, 'var(--ball-iris)', 0],
  ]));

  // The classic panel: lit from the top left, as it is in the photograph.
  node.append(gradient('linearGradient', 'db-red', { x1: 0, y1: 0, x2: 1, y2: 1 }, [
    [0, 'var(--red-hi)'],
    [0.55, 'var(--red)'],
    [1, 'var(--red-lo)'],
  ]));
  node.append(gradient('radialGradient', 'db-red-sheen', { cx: '22%', cy: '14%', r: '70%' }, [
    [0, '#ffffff', 0.14],
    [1, '#ffffff', 0],
  ]));

  const bloom = el('filter', {
    id: 'db-bloom', x: '-70%', y: '-70%', width: '240%', height: '240%',
  });
  bloom.append(el('feGaussianBlur', { stdDeviation: 18 }));
  node.append(bloom);

  const clip = el('clipPath', { id: 'db-face' });
  clip.append(el('rect', {
    x: panel.x + 18, y: panel.y + 18, width: panel.w - 36, height: panel.h - 36, rx: Math.max(0, panel.r - 14),
  }));
  node.append(clip);

  return node;
}

/* ============================================================== evolved */

/**
 * The finish: fine rays from the release point to the bezel, at a whisper of
 * opacity. It is what makes a dial look machined rather than printed, and here
 * it also quietly says where everything comes from.
 */
function soleil(origin) {
  const rays = 180;
  const reach = 1700;
  const parts = [];
  for (let i = 0; i < rays; i++) {
    const a = (i / rays) * Math.PI * 2;
    parts.push(`M ${origin.x} ${origin.y} L ${(origin.x + Math.cos(a) * reach).toFixed(1)} `
      + `${(origin.y + Math.sin(a) * reach).toFixed(1)}`);
  }
  return el('path', { class: 'soleil', d: parts.join(' '), 'clip-path': 'url(#db-face)' });
}

/** A small rhombus: the full stop of every hairline rule on the faceplate. */
function lozenge(x, y, r) {
  return el('path', { class: 'board-lozenge', d: `M ${x - r} ${y} L ${x} ${y - r} L ${x + r} ${y} L ${x} ${y + r} Z` });
}

/** The faceplate: a widely spaced wordmark between two hairlines. */
function faceplate(view) {
  const group = el('g', { class: 'faceplate' });
  const mid = view.w / 2;
  const y = 92;

  // Letter-spacing also trails the last glyph, so centring the advance box
  // leaves the word visually half a space to the left. Put it back.
  const word = el('text', { class: 'board-wordmark', x: mid, y, dx: 6, 'text-anchor': 'middle' });
  word.textContent = 'DECISION';
  group.append(word);

  const ruleY = y - 7;
  for (const [x1, x2, tip] of [[118, mid - 150, mid - 150], [mid + 150, view.w - 118, mid + 150]]) {
    group.append(el('line', { class: 'board-rule', x1, y1: ruleY, x2, y2: ruleY }));
    group.append(lozenge(tip, ruleY, 3.2));
  }
  return group;
}

const CHANNEL_LAYERS = ['channel-edge', 'channel-core', 'channel-sheen'];

function channels(layout) {
  const group = el('g', { class: 'channels' });
  for (const cls of CHANNEL_LAYERS) {
    group.append(el('path', { class: `channel ${cls}`, d: layout.channelPath }));
  }
  return group;
}

/**
 * The crossing bands: every strand laid down, then each crossing re-laid with
 * the right strand on top.
 *
 * These channels cross; they never merge, and the drawing has to say so or the
 * board's whole claim looks false. At each crossing the strand that goes over
 * is redrawn, clipped to a small disc, on a bridge cut from the panel's own
 * lacquer — the same gradients in the same space — so the strand beneath breaks
 * off cleanly and visibly runs on underneath.
 *
 * Which strand goes over is decided per crossing (layout.js), alternating along
 * every strand the way a plain weave does, rather than by drawing order, which
 * can only ever lay one whole family of strands over another.
 */
function strandLayers(d) {
  const group = el('g', { class: 'weave-strand' });
  for (const cls of CHANNEL_LAYERS) {
    group.append(el('path', { class: `channel ${cls}`, d }));
  }
  return group;
}

/**
 * The patch at a crossing is clipped to a strip lying along the strand that
 * goes *under*, a hair wider than it. Inside that strip the strand on top is
 * redrawn with its bridge, which is exactly the region where it covers the one
 * beneath; outside it nothing changes, so a patch can never reach a neighbouring
 * crossing, and its clipped edges only ever cut across the top strand's own
 * identical copy, where a cut cannot show.
 */
function strip(clips, id, crossing, halfWidth, halfLength) {
  const { x, y, underDir: u } = crossing;
  const n = { x: -u.y, y: u.x };
  const corner = (a, b) => `${(x + u.x * a + n.x * b).toFixed(2)},${(y + u.y * a + n.y * b).toFixed(2)}`;
  const clip = el('clipPath', { id });
  clip.append(el('polygon', {
    points: [
      corner(-halfLength, -halfWidth), corner(halfLength, -halfWidth),
      corner(halfLength, halfWidth), corner(-halfLength, halfWidth),
    ].join(' '),
  }));
  clips.append(clip);
  return `url(#${id})`;
}

function weave(layout) {
  const group = el('g', { class: 'weave' });
  for (const strand of layout.weave) group.append(strandLayers(strand.d));

  const clips = el('defs');
  group.append(clips);
  const halfWidth = layout.groove / 2 + 1;
  const halfLength = layout.groove * 2.2;

  layout.crossings.forEach((crossing, i) => {
    const { d } = layout.weave[crossing.over];
    const patch = el('g', { 'clip-path': strip(clips, `db-x${i}`, crossing, halfWidth, halfLength) });
    patch.append(el('path', { class: 'channel weave-bridge', d }));
    patch.append(el('path', { class: 'channel weave-bridge-glow', d }));
    for (const cls of CHANNEL_LAYERS) {
      patch.append(el('path', { class: `channel ${cls}`, d }));
    }
    group.append(patch);
  });
  return group;
}

/** The release point: a gold setting the pearl waits in. */
function chaton(entry, ballR) {
  const group = el('g', { class: 'chaton', transform: `translate(${entry.x} ${entry.y})` });
  group.append(el('circle', { class: 'chaton-seat', r: (ballR + 7).toFixed(2) }));
  group.append(el('circle', { class: 'chaton-rim', r: (ballR + 7).toFixed(2) }));
  group.append(el('circle', { class: 'chaton-rim chaton-rim-outer', r: (ballR + 12).toFixed(2) }));
  return group;
}

/** An open-topped cup with rounded heel, as path data. */
function cupPath(x0, x1, top, bottom, closed) {
  const r = Math.min(20, (x1 - x0) / 2);
  const d = `M ${x0} ${top} L ${x0} ${bottom - r} Q ${x0} ${bottom} ${x0 + r} ${bottom} `
    + `L ${x1 - r} ${bottom} Q ${x1} ${bottom} ${x1} ${bottom - r} L ${x1} ${top}`;
  return closed ? `${d} Z` : d;
}

/** Evolved bottom edge: a hairline cup, a jewel of the option's colour, its letter. */
function evolvedBin(bin) {
  const group = el('g', { class: `bin bin-${bin.kind}` });
  group.style.setProperty('--bin-color', binColor(bin));
  group.style.color = binColor(bin);

  const x0 = bin.x + 7;
  const x1 = bin.x + bin.width - 7;
  const top = bin.y;
  const bottom = bin.y + bin.height;
  const cx = bin.x + bin.width / 2;

  group.append(el('rect', {
    class: 'bin-bloom', x: x0, y: top, width: x1 - x0, height: bottom - top, rx: 20, filter: 'url(#db-bloom)',
  }));
  group.append(el('path', { class: 'bin-well', d: cupPath(x0, x1, top, bottom, true) }));
  group.append(el('path', { class: 'bin-fill', d: cupPath(x0, x1, top, bottom, true) }));
  group.append(el('path', { class: 'bin-rim', d: cupPath(x0, x1, top, bottom, false) }));
  // Two tiny returns at the lip, so the cup reads as a made thing rather than a stroke.
  group.append(el('path', {
    class: 'bin-rim', d: `M ${x0 - 5} ${top} L ${x0} ${top} M ${x1} ${top} L ${x1 + 5} ${top}`,
  }));

  group.append(el('circle', { class: 'bin-jewel', cx, cy: bottom + 22, r: 4 }));

  const label = el('text', {
    class: 'bin-label',
    x: cx,
    y: bin.labelY,
    'text-anchor': 'middle',
  });
  label.textContent = binLetter(bin);
  group.append(label);

  return group;
}

function pegNode(peg, r) {
  const group = el('g', { class: 'peg', transform: `translate(${peg.x.toFixed(2)} ${peg.y.toFixed(2)})` });
  group.append(el('circle', { class: 'peg-seat', r: (r + 3).toFixed(2) }));
  group.append(el('circle', { class: 'peg-body', r: r.toFixed(2) }));
  return group;
}

function renderEvolved(svg, layout) {
  const { view, panel } = layout;

  svg.append(el('rect', {
    class: 'board-panel', x: panel.x, y: panel.y, width: panel.w, height: panel.h, rx: panel.r,
  }));
  svg.append(el('rect', {
    class: 'board-glow', x: panel.x, y: panel.y, width: panel.w, height: panel.h, rx: panel.r,
  }));
  svg.append(soleil(layout.entry));
  svg.append(el('rect', {
    class: 'board-bezel',
    x: panel.x + 18, y: panel.y + 18, width: panel.w - 36, height: panel.h - 36, rx: panel.r - 14,
  }));

  svg.append(faceplate(view));
  svg.append(channels(layout));
  svg.append(weave(layout));
  svg.append(chaton(layout.entry, layout.ballR));

  const pegNodes = [];
  const pegs = el('g', { class: 'pegs' });
  for (const peg of layout.pegs) {
    const node = pegNode(peg, layout.groove * 0.36);
    pegNodes.push(node);
    pegs.append(node);
  }
  svg.append(pegs);

  const binNodes = [];
  const bins = el('g', { class: 'bins' });
  for (const bin of layout.bins) {
    const node = evolvedBin(bin);
    binNodes.push(node);
    bins.append(node);
  }
  svg.append(bins);

  return { pegNodes, binNodes, bins };
}

/* ============================================================== classic */

/**
 * A pocket, as path data: a pill whose ends either round off or taper into the
 * channel that feeds them — the bottle shape the pockets have on the panel.
 * `inset` shrinks the whole outline evenly, for the floor drawn inside the cut.
 */
function pocketPath(cx, cy, { w, h, taper }, groove, inset = 0) {
  const hw = w / 2 - inset;
  const hh = h / 2 - inset;
  const g = groove / 2 - inset;
  const xl = cx - hw;
  const xr = cx + hw;
  const t = h * 0.78;
  const left = taper === 'left' || taper === 'both';
  const right = taper === 'right' || taper === 'both';
  const f = (n) => n.toFixed(2);

  const parts = [`M ${f(left ? xl + t : xl + hh)} ${f(cy - hh)}`];
  parts.push(`L ${f(right ? xr - t : xr - hh)} ${f(cy - hh)}`);
  if (right) {
    parts.push(`C ${f(xr - t * 0.45)} ${f(cy - hh)} ${f(xr - t * 0.4)} ${f(cy - g)} ${f(xr)} ${f(cy - g)}`);
    parts.push(`L ${f(xr)} ${f(cy + g)}`);
    parts.push(`C ${f(xr - t * 0.4)} ${f(cy + g)} ${f(xr - t * 0.45)} ${f(cy + hh)} ${f(xr - t)} ${f(cy + hh)}`);
  } else {
    parts.push(`A ${f(hh)} ${f(hh)} 0 0 1 ${f(xr - hh)} ${f(cy + hh)}`);
  }
  parts.push(`L ${f(left ? xl + t : xl + hh)} ${f(cy + hh)}`);
  if (left) {
    parts.push(`C ${f(xl + t * 0.45)} ${f(cy + hh)} ${f(xl + t * 0.4)} ${f(cy + g)} ${f(xl)} ${f(cy + g)}`);
    parts.push(`L ${f(xl)} ${f(cy - g)}`);
    parts.push(`C ${f(xl + t * 0.4)} ${f(cy - g)} ${f(xl + t * 0.45)} ${f(cy - hh)} ${f(xl + t)} ${f(cy - hh)}`);
  } else {
    parts.push(`A ${f(hh)} ${f(hh)} 0 0 1 ${f(xl + hh)} ${f(cy - hh)}`);
  }
  parts.push('Z');
  return parts.join(' ');
}

/**
 * The milled cut, built up in layers the way the photograph shows it: a lighter
 * lip where the light catches the lower edge, the dark wall in shadow under the
 * upper edge, then the grey plate showing through as a floor, with a soft sheen
 * where it faces the light. Slots, pockets and the loading pill all share them.
 */
const CUT_LAYERS = [
  { cls: 'cut-lip', grow: 1.6, dy: 1.4 },
  { cls: 'cut-wall', grow: 0, dy: 0 },
  { cls: 'cut-floor', grow: -3.2, dy: 2.4 },
  { cls: 'cut-sheen', grow: -7.4, dy: 4 },
];

function classicCuts(layout) {
  const group = el('g', { class: 'cuts' });
  const pill = { ...layout.entryPill, taper: 'none' };

  for (const { cls, grow, dy } of CUT_LAYERS) {
    const layer = el('g', { class: cls, transform: `translate(0 ${dy})` });
    layer.append(el('path', {
      class: 'cut-path',
      d: layout.channelPath,
      'stroke-width': (layout.groove + grow * 2).toFixed(2),
    }));
    for (const shape of [...layout.bins.map((b) => ({ x: b.x, y: b.y, ...b.pocket })), pill]) {
      layer.append(el('path', {
        class: 'cut-shape', d: pocketPath(shape.x, shape.y, shape, layout.groove, -grow),
      }));
    }
    group.append(layer);
  }
  return group;
}

/**
 * The marks are painted on the bare panel, drawn here as strokes rather than set
 * as type: font glyphs for ✕ ↻ ✓ vary wildly between systems, and on the panel
 * they are three thin brush marks of the same weight.
 */
function markPath(kind) {
  if (kind === 'no') return 'M -23 -23 L 23 23 M 23 -23 L -23 23';
  if (kind === 'yes') return 'M -25 2 L -8 21 L 26 -25';
  // ↻: an open circle, the gap at the top right, an arrowhead on the open end.
  const r = 20;
  const p = (deg) => {
    const a = (deg * Math.PI) / 180;
    return [(r * Math.cos(a)).toFixed(2), (2 + r * Math.sin(a)).toFixed(2)];
  };
  const [sx, sy] = p(-115);
  const [ex, ey] = p(-35);
  // The head trails back along the tangent, its two barbs 35° either side.
  const back = (-35 * Math.PI) / 180;
  const tx = Math.sin(back);
  const ty = -Math.cos(back);
  const barb = (deg) => {
    const a = (deg * Math.PI) / 180;
    const bx = -(tx * Math.cos(a) - ty * Math.sin(a)) * 9;
    const by = -(tx * Math.sin(a) + ty * Math.cos(a)) * 9;
    return `${(Number(ex) + bx).toFixed(2)} ${(Number(ey) + by).toFixed(2)}`;
  };
  return `M ${sx} ${sy} A ${r} ${r} 0 1 0 ${ex} ${ey} M ${barb(35)} L ${ex} ${ey} L ${barb(-35)}`;
}

function classicBin(bin, groove) {
  const group = el('g', { class: `bin bin-${bin.kind} bin-classic` });
  group.style.setProperty('--bin-color', binColor(bin));

  group.append(el('ellipse', {
    class: 'bin-bloom', cx: bin.x, cy: bin.y, rx: bin.pocket.w * 0.75, ry: bin.pocket.h,
    filter: 'url(#db-bloom)',
  }));
  group.append(el('path', {
    class: 'bin-light', d: pocketPath(bin.x, bin.y + 2.4, bin.pocket, groove, 3.2),
  }));
  group.append(el('path', {
    class: 'bin-mark', d: markPath(bin.kind), transform: `translate(${bin.x} ${bin.markY})`,
  }));
  return group;
}

function renderClassic(svg, layout) {
  const { panel } = layout;

  svg.append(el('rect', {
    class: 'classic-panel', x: panel.x, y: panel.y, width: panel.w, height: panel.h, rx: panel.r,
  }));
  svg.append(el('rect', {
    class: 'classic-sheen', x: panel.x, y: panel.y, width: panel.w, height: panel.h, rx: panel.r,
  }));

  const word = el('text', {
    class: 'classic-wordmark', x: layout.wordmark.x, y: layout.wordmark.y, 'text-anchor': 'end',
  });
  word.textContent = 'DECISION';
  svg.append(word);

  svg.append(classicCuts(layout));

  const binNodes = [];
  const bins = el('g', { class: 'bins' });
  for (const bin of layout.bins) {
    const node = classicBin(bin, layout.groove);
    binNodes.push(node);
    bins.append(node);
  }
  svg.append(bins);

  return { pegNodes: [], binNodes, bins };
}

/* ================================================================ board */

/**
 * @param {SVGSVGElement} svg
 * @param {{mode:'evolved'|'classic', k?:number}} spec
 * @returns {{layout:object, ball:SVGGElement, binNodes:SVGGElement[],
 *            pegNodes:SVGGElement[], bins:SVGGElement}}
 */
export function renderBoard(svg, spec) {
  const classic = spec.mode === 'classic';
  const layout = classic ? buildClassicLayout() : buildLayout(spec.k);
  const { view } = layout;

  svg.setAttribute('viewBox', `0 0 ${view.w} ${view.h}`);
  svg.style.setProperty('--groove-w', layout.groove.toFixed(2));
  svg.style.setProperty('--floor-w', layout.floor.toFixed(2));
  svg.replaceChildren();
  svg.append(defs(layout.panel));

  const parts = classic ? renderClassic(svg, layout) : renderEvolved(svg, layout);

  const pulse = el('g', {
    class: 'entry-pulse', transform: `translate(${layout.entry.x} ${layout.entry.y})`,
  });
  pulse.append(el('circle', { r: 30 }));
  pulse.append(el('circle', { r: 30 }));
  svg.append(pulse);

  const r = layout.ballR;
  const ball = el('g', { class: 'ball', transform: `translate(${layout.entry.x} ${layout.entry.y})` });
  ball.append(el('circle', { class: 'ball-body', r: r.toFixed(2) }));
  ball.append(el('circle', { class: 'ball-iris', r: r.toFixed(2) }));
  ball.append(el('ellipse', {
    class: 'ball-spec',
    cx: (-r * 0.32).toFixed(2),
    cy: (-r * 0.38).toFixed(2),
    rx: (r * 0.26).toFixed(2),
    ry: (r * 0.18).toFixed(2),
    transform: `rotate(-35 ${(-r * 0.32).toFixed(2)} ${(-r * 0.38).toFixed(2)})`,
  }));
  svg.append(ball);

  return { layout, ball, ...parts };
}

export function placeBall(ball, x, y) {
  ball.setAttribute('transform', `translate(${x.toFixed(2)} ${y.toFixed(2)})`);
}
