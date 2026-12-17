# 決策板 Decision Board

A decision board as an installable PWA. Drop a ball, let it roll down the forks,
and take the answer it lands on. Works offline, no build step, no dependencies.

It ships as two boards, and you pick one before you start:

- **Classic** — the red 40×40cm "DECISION" toy, its maze traced from a
  photograph of the panel, with its three printed outcomes ✕ / ↻ / ✓ and its
  bias faithfully reproduced.
- **Evolved** — the same idea with the maths fixed: 2–5 options of your own,
  every one exactly as likely as the others.

---

## Why the physical board is not fair, and the evolved one is

On the toy, paths **merge**: going round one way and coming back lands you in
the same hole as going round the other. Once paths merge, landing slots stop
being equally likely — on the photographed panel the middle pocket takes half of
every drop (see below), and on a plain Galton board the slots follow a binomial
distribution. For 3 or 5 options there is provably no way to carve binomial
weights into equal groups at all.

Here the channels **never merge after a split**. With depth `d` there are `2^d`
exits and every root-to-exit path has probability exactly `1/2^d`, so the exits
divide exactly evenly. Each fork is a genuine 50/50 taken from
`crypto.getRandomValues` (see `js/rng.js`) — the outcome is decided by the forks
themselves, not chosen in advance and animated afterwards.

| Options | Exits | Per option | Each option's chance | Retry |
|--------:|------:|-----------:|---------------------:|------:|
| 2 | 16 | 7 | 43.75% | 12.5% |
| 3 | 16 | 5 | 31.25% | 6.25% |
| 4 | 16 | 4 | 25% | — |
| 5 | 16 | 3 | 18.75% | 6.25% |

The retry slot absorbs exits that will not divide evenly, so four options — which
split 16 perfectly — do not get one. Two options are the deliberate exception:
8/8 would also divide perfectly, but the physical board's silhouette is
A / retry / B, so they keep a 7/2/7.

Bins are laid out left to right in option order with the retry slot inserted
after the ⌈k/2⌉-th option, which puts it dead centre for two options.

### The weave, and why the board needs one

Being fair is not the same as being *suspenseful*, and the first version was
fair but gave itself away. Bins own runs of consecutive positions, and the fork
bits read as a binary number with the first fork as the most significant bit —
so with two options, going left at the very first fork landed in exits 0–7, of
which seven belonged to A. One fork out of four and the answer was 87.5%
settled; the remaining three only decided whether it clipped the retry slot.

The fix is a permutation, not a different shape. Below the last fork row the
channels cross over and under each other in a woven band, carrying exit `e` to
the landing slot whose index is `e` with its bits reversed. The first fork now
controls the *least* significant bit of the landing slot, so it picks odd or
even positions spread along the whole bottom edge, and the last fork is what
finally chooses a side.

Worst-case share held by any one bin once the first fork has been taken:

| Options | Before | After |
|--------:|-------:|------:|
| 2 | 87.5% | 50% |
| 3 | 62.5% | 37.5% |
| 4 | 50% | 25% |
| 5 | 37.5% | 25% |

Fairness is untouched, and that is the whole reason for using a permutation:
bit reversal is a bijection, so every exit still has probability exactly
`1/2^depth` and every bin still owns exactly as many paths as it owns slots.
The channels **cross**; they still never merge, and the drawing says so. The
band is drawn as a plain weave: every crossing strand runs at one shared angle,
so the crossings form a lattice rather than a tangle, and over and under
alternate along every strand. A painter's order cannot do that — whatever is
drawn last is on top everywhere — so `layout.js` finds every crossing and
two-colours them so consecutive crossings along a strand always disagree, and
`render.js` re-lays the top strand at each one on a bridge cut from the panel's
own lacquer, with the groove beneath visibly running on underneath.

`test/fairness.mjs` asserts both halves of that: the weave is a bijection, and
no single fork leaves any bin above 55%. The second assertion would have failed
on the old board, which is the point of having it.

## The classic board keeps its bias

Classic mode is not the evolved board in a red skin — it is a different draw,
over a different object. The panel is traced from a photograph of the toy: one
milled maze of twelve rows, each row a zigzag of four tilted slots running the
full width, joined in pairs by a hairpin bend at either edge. Holes drop the
ball from row to row, alternating between the centre column and the two inner
ones. A short slot at the top takes the ball in from a loading pill; a channel
along the bottom carries it to one of three pockets.

The tilt is what makes it a machine rather than a drawing. Along every row the
columns alternate between peaks and valleys, and every hole is in a valley. A
ball on a peak rolls off one way or the other — that is a fork, and a true 50/50
— then rolls downhill to the hole it lands on. `js/classic.js` walks exactly
that maze, and the animation follows the very stops the walk took, so the ball
can never leave a slot that is drawn.

Paths merge — round a hairpin and back, or across the middle and back, both
arrive at the same hole — and the bias turns out to live entirely in the last
row. ↻ sits in the valley between both final drops, so it catches half of every
ball whatever the maze above did, while ✕ and ✓ can each be reached from one
side only:

| Pocket | Reached from | Chance |
|:-------|:-------------|-------:|
| ✕ no | the left drop | 25% |
| ↻ again | both drops | 50% |
| ✓ yes | the right drop | 25% |

Yes and no are symmetric, which is the part the toy gets right. The middle
pocket is one of three and takes half of every drop, which is the part it does
not — on the evolved board the same three outcomes put "go again" at 12.5%. The
fairness panel shows both numbers side by side.

The maths assumes every fork is a fair 50/50, as it is here. A real ball on a
real board, tilted by a real hand, is not obliged to agree.

## Verifying those claims

```bash
node test/fairness.mjs   # the evolved board is exactly fair
node test/classic.mjs    # the classic board is exactly as biased as documented
```

The two are mirror images: one proves an absence of bias, the other proves the
presence of a specific one. Both run in CI before anything is published.

For `fairness.mjs`, part 1 is a proof rather than a sample: it enumerates all `2^d` fork sequences
and asserts every option owns exactly the same number of paths, that bits → exit
is a bijection, and that the bins tile the row with no gaps or overlaps. Part 2
then drives the real `drop()` through 1,000,000 draws with the real crypto bit
source and chi-square tests the result, which is what would catch an off-by-one
between the RNG and the exit mapping.

## The two boards are drawn as two objects

The evolved board is an instrument: black lacquer with its channels inlaid in
gold — a fine rim either side of a black core — a gold stud at every fork, and a
pearl for a ball, waiting in a setting at the top. A sunburst of rays runs from
that release point to the bezel at a whisper of opacity, the way the finish on a
watch dial does. The forks part as smooth wishbones; the weave below is a
lattice; the outcomes land in open hairline cups with each letter set in a
Didone beneath a jewel of its colour. Everything on it is a hairline except the
pearl, which is the point. In Ivory the same instrument is fired as porcelain,
its channels engraved in ink and the pearl a black one.

The classic board is the toy, and every value in `css/board-classic.css` was
sampled from the photograph: a warm red lit from the top left, cuts that show a
grey plate rather than black, a lighter lip on each cut's lower edge where the
light catches it, bottle-shaped pockets, a plain roman DECISION, and ✕ ↻ ✓
painted on as brush strokes rather than set as type.

## The drop is a ceremony

A fair draw that resolves in a popup feels like a coin flip you did not watch,
so the result is staged rather than announced. Pressing the button dims the
whole page to a vignette and leaves the board as the only lit object; the
release point pulses while nothing happens; the ball takes a beat at each fork
and the peg it commits to flashes as it passes; the winning bin ignites and the
others fall away; and only after a held silence does the verdict name the
answer, one line at a time.

None of it touches the draw. `drop()` has already returned before the first
pixel moves — the whole sequence is a replay, which is why tapping the board to
skip it cannot change what it says. `prefers-reduced-motion` removes the pauses
and the descent entirely and goes straight to the verdict.

The two themes are the same instrument in different materials, and share every
token in `css/tokens.css` — only the palette differs. Option colours are CSS
custom properties rather than fixed hex values, because a colour luminous enough
against obsidian is unreadable on paper: the *index* is the option's identity,
and each theme cuts its own value for it.

## Running it locally

```bash
python3 -m http.server 8765
# then open http://localhost:8765/
```

It must be served over HTTP rather than opened as a `file://` URL — ES modules
and the service worker both require an origin.

## Deploying

Static files, so anything that serves a directory works. For GitHub Pages:
set **Settings → Pages → Source** to **GitHub Actions** once, and
`.github/workflows/pages.yml` publishes every push to `main` — but only after
both test suites pass.

## Layout

```
index.html            single page: mode picker, setup, board, sheets
app.webmanifest       PWA manifest
sw.js                 offline cache (cache-first, versioned)
css/tokens.css        type, space, radii and motion — shared by both themes
css/base.css          structure and components
css/theme-ritual.css  "Ritual" — obsidian and brass, the default
css/theme-ivory.css   "Ivory" — paper and ink, for daylight
css/board-classic.css the classic panel's material — red paint, grey cuts, steel
js/tree.js            evolved board: shapes, exit -> option mapping, drop()
js/classic.js         classic board: the photographed maze and its walk
js/rng.js             crypto-backed fair bit source
js/layout.js          geometry: grooves, the weave and its crossings, ball routes
js/render.js          draws the SVG board
js/animate.js         walks the ball along the route
js/state.js           options, persistence, share links
js/i18n.js            zh-Hant / en strings
js/history.js         recent results
js/main.js            wiring
test/fairness.mjs     the evolved board's fairness proof and chi-square test
test/classic.mjs      the classic board's bias proof and chi-square test
tools/make-icons.py   regenerates icons/ (needs Pillow)
```

## Features

- Two boards — Classic (✕ / ↻ / ✓, the photographed maze, biased like the
  toy) and Evolved (2–5 options of your own, exactly fair) — chosen before each
  board is built
- Optional question, bilingual UI (繁體中文 / English)
- Two themes: Ritual (obsidian and brass) and Ivory (paper and ink)
- Installable and fully offline after first load
- Share a board as a link (`?q=…&o=…&o=…`, or `?m=classic&q=…`); options never
  leave the device otherwise
- Local history of past decisions
- Honours `prefers-reduced-motion` by showing the result without the animation —
  the draw is identical either way
- Tapping the board fast-forwards the replay; it cannot change the outcome
- The wordmark is a link back to the start
