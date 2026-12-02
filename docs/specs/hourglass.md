# Spec: the hourglass gecko

Decided 2 Dec 2026 by atomiquest: study C from `docs/research/motion-study/`. The reference code (sample data only) is `docs/research/motion-study/hourglass.html`; the comparison with the other two studies is `index.html` in the same folder.

## What the visitor sees

1. **A gecko clinging head-up to bark** in a tall scene: text on the left and the gecko on the right on desktop; stacked on phones, with the gecko filling the screen. Keep the anatomy work already done (head, lidded eyes, legs, toe pads) and turn it upright.
2. **Launches appear at the hips.** Each scale is one real token from `data/snapshot.json`.
3. **Climbing.** While a token keeps trading, its scale climbs the back. Height shows how long it has lasted, on a log scale, with faint labelled bands across the back like growth rings: 1 hour, 6 hours, 1 day, 1 week, 1 month.
4. **Loosening.** Shortly before it stops trading, a scale goes pale and lifts (rule below).
5. **Falling.** When a token stops trading, its scale falls into the tail and settles from the tip up.
6. **The drop.** When the tail is full it cracks at the base, drops to the foot of the tree, wriggles and lies there; a fresh tail grows. Dropped tails pile up at the foot of the tree.
7. **The end beat.** Survivors sit at their height on the back; the pile lies at the foot. Next to the shoulders: the real number still trading. Next to the pile: the real number that dropped off. The headline sentence keeps its current fair-survival figures.
8. **Every scale is clickable:** on the body, in the tail and in the dropped tails, it opens the existing token card.
9. **The scrubber is the launch timeline** (kept from study A): dates along it, so you can still find which days left survivors.
10. **Wallet view:** the same scene with the wallet's tokens, the tail sized to the wallet.
11. **Attribution** stays right next to the scene.

## Data mapping

- Launch: `L`; drop-off: `D` (`null` means still trading). Age at playback time `T`: `T - L`.
- Height: a log scale of age in hours from the hips (0) to the shoulders (the oldest possible age in the window), with the bands above drawn at fixed ages.
- Playback: the whole window (60 days) in about 30 seconds. The first day should run slower so climbing is visible; the designer decides the curve and labels the speed change.
- The headline, launchpad rows and fair-survival rule are unchanged.

What the real data looks like (snapshot of 1 Dec, counted the way the page counts: 2,335 launches with `L` from 0 to 60): 2,258 dropped off and 77 were still trading. Of those that dropped off, 48% did so within an hour, 76% within 6 hours, 82% within a day and 90% within a week. The hour figure is mostly a rule, not a measurement: candles are 4 hours wide, and a token that never traded, or traded only in its launch candle, is given a drop-off one hour after launch (1,055 tokens, 47%). Don't quote it as a finding. So most scales fall from the lowest bands, and the few above "1 week" stand out.

## Rules (set by the data-analyst, 2 Dec 2026)

Numbers are from the snapshot of 1 Dec (21:49 UTC), counted the way the page counts: 2,335 launches with `L` from 0 to 60, of which 2,258 dropped off and 77 are still trading.

### 1. Loosening

- **New field `S`** on every token, in days from `window_start` with 4 decimals, like `L` and `D`. The bar is in the snapshot as `loosening.share_of_peak` (0.1).
- **Dropped off:** `S` is the end of the last 4-hour candle in which the token traded at least $1,000 and at least 10% of its own peak 4-hour volume. After it, volume stayed under that bar until drop-off. If no candle reached $1,000, `S = L` (loose from launch). If that candle was its last trading candle, `S = D` (no measurable pale phase).
- **Still trading:** `S = null`. Survivors are never drawn loose. "For good" can't be known while a token trades; at 10%, 15 to 22 of the 77 survivors would otherwise look like they were dying.
- **What it gives** (estimated from `v`, see the fallback): of 2,258 dropped off, 845 are loose from launch (37%), 1,119 have no measurable phase (50%: they traded in one 4-hour candle or collapsed in their last one), and 294 have a measured phase (13%), 143 of them a day or longer. Median measured phase 20 hours. 4-hour candles set the limit: no phase can be measured shorter than 4 hours.
- **Why 10%:** a higher bar adds few tokens (50% gives 21% instead of 13%) but stretches the measured phase to a median of 65% of those tokens' lives (48% at 10%), which is no longer "shortly before". 5% drops the share to 8%.
- **On screen:** a scale is pale from `S`. It stays pale for at least 0.4 s of real time before it falls; if `S` is too close to `D`, the fall waits, never more than 0.4 s after `D`. Its height stops at its age at `D` while it waits. After the first day of playback 0.4 s is about one day of data (about 1.6 hours during the slow first day), so only the phases of a day or more read as pale on their own; for the rest, the 0.4 s beat is the loosening. Counters count at `D`; show the end beat once the last scale has landed. When scrubbing, and with reduced motion, there is no beat; use data time only.
- **Fallback when `S` is missing** (snapshots made before this field). For a token that dropped off, with bar = max(1000, 0.1 × `pk`): `ia` = last index of `v` at or above 1,000; `j` = last index at or above the bar.
  - `ia` < 0: `S = L`.
  - `j` ≥ `ia`: `S = D`.
  - `v` has fewer than 48 entries (one per candle): `S = max(L, D − (ia − j) / 6)`.
  - `v` has 48 entries (summed buckets): `S = min(D, L + (j + 1) × (D − L) / 48)`.
  - Still trading: `null`.
  This matches the script exactly on the 1,893 dropped tokens whose candles have no gaps. On the other 365 it gives a shorter pale phase, never a longer one.

### 2. Height

- `y = ln(1 + h) / ln(1 + H)`, from 0 at the hips to 1 at the shoulders. `h` is age in hours at playback time, `(min(T, D) − L) × 24`; `H = window_days × 24` (1,440).
- Bands as fractions of hips to shoulders: 1 hour 0.095, 6 hours 0.268, 1 day 0.443, 1 week 0.705, 1 month 0.905. The closest pair is 17 points apart, so no labels collide. The 1-month band sits 9.5 points under the shoulders; keep the "still trading" label clear of it.
- Deaths: 1,855 of 2,258 (82%) fall from the 1-day band or lower, 215 from above 1 week, 52 from above 1 month. 1,055 fall from exactly the 1-hour band: that is the one-hour rule above, so that stripe is a rule, not a measured time.
- Survivors at the end (77): 56 are under a day old (7 under an hour, 27 at 1 to 6 hours, 22 at 6 to 24 hours; 42 of the 77 are launches followed from birth in the last 12 hours). 2 sit between a day and a week, 9 between a week and a month (heights 0.75 to 0.89), and 10 above a month (0.91 to 0.98).
- Why `1 + h`: it spreads the bands evenly. A smaller offset lifts the hour band but squeezes the top; a larger one pushes the hour band down to the hips.

### 3. Tail size

- Computed, then stated on the page: tail = max(100, round(dropped / 6.5 / 50) × 50), where dropped counts the dead tokens in the scene. Today: 2,258 → **350**, so 6 drops and 158 tokens left in the last, partly filled tail.
- Why not a fixed number: launches followed from birth add up to 144 a run, two runs a day. By 15 Dec the snapshot may hold about 6,000 tokens (the page keeps at most 4,000), and a fixed 350 would give over 10 drops. The formula gives 5 to 8 drops for anything from 500 to 8,000 dead tokens.

### 4. Wallet tail size

- Tail = max(5, ceil(n / 3)), where `n` is the wallet's launchpad tokens in the scene. Drops = floor(dead / tail).
- From 15 tokens up that is about floor(3 × share dead): a third dead drops the tail once, two thirds twice, all of them three times. A wallet more than half dead drops at least once from 8 tokens up; smaller wallets need 5 dead.
- A 30-token wallet with 78% dead (23 tokens): tail 10, 2 drops, 3 left in the tail. The sample wallet (24 to 37 tokens, about 78% dead) gives 2 drops.

### End beat

- Next to the shoulders: 77 still trading. Next to the pile: 2,258 dropped off. Both are counts of the tokens in the scene (`L` from 0 to `window_days`), so they always add up to the launches shown.
- The headline keeps fair survival, a different subset: 7 of 346 fair launches old enough to judge lasted a week (2.0%, shown as "1 in 49"). The figures don't conflict, but the sentence should make clear that "1 in 49" comes from the fair subset, not from the 2,258.

## Proportions: turnip with a curl (ON HOLD, don't build)

**On hold since 2 Dec, 10:00:** atomiquest dropped the swollen turnip tail (not every gecko has one). A new pick with an ordinary tapered tail is coming; this section will be rewritten. Don't build it.

atomiquest found the long thin tail too much for the head. Picked from the proportion study: "Turnip with a curl", the build of the real turnip-tailed gecko (a tree-trunk gecko with a wide head, stout body and a swollen tail about as long as its body), with the thin end of the tail curled. Reference: `docs/research/proportion-study/index.html` (head `stout`, tail `turnipCurl`, `relax`) and `four-plus-five.png`. The study's numbers are in its own coordinates; below they are given as ratios so they carry over to `GEO`.

1. **Head and trunk.** The live head and trunk (`BODY`) are already close to the study's stout build: keep them. Make the legs sturdier if they look thin beside the new tail (the study uses 1.3× length, thickness and toe pads).
2. **Tail length.** About 1.0× the body (snout to vent), measured along the centre line, curl included.
3. **Tail centre line.** Straight down from the vent for about 0.6× the body length, then a curl that turns toward the visitor's right and up: a log spiral starting at a radius of about 0.145× the body length, tightening by e^(−0.24) per radian, through about 310° (5.4 rad). The tip ends inside the curl, clear of the swollen part.
4. **Tail width** (replaces `tailW` and the fleshy base `SLV`), from the vent (0) to the tip (1), as a share of the widest part of the trunk, with cosine easing between points: 0 → the hip width (no step at the vent), 0.10 → 0.92, 0.25 → 1.06, 0.42 → 0.94, 0.55 → 0.61, 0.66 → 0.41, 0.82 → 0.22, 1 → 0.05. The swelling sits in the straight part; the curl is the thin end.
5. **Slots.** Unchanged rule: `CAP` slots fitted to the tail by `fitSlots`, filled tip first, so the curl fills first and then the swollen part, like the bottom of an hourglass. The tail is wider than before, so the same `CAP` gives bigger scales by itself. Check the wallet view with a small `CAP` (5 to 10): if the dead all land in the thin curl and are too small to click, start the wallet tail's slots at the swollen part instead.
6. **The drop.** While a dropped tail falls, its curl relaxes: blend its centre line from the curled rest pose to a nearly straight line of the same length (the study bows it by about 4% of its length), keeping widths and slot positions along the length. Use the straight version for the pile, so `PX`/`PY` and the clickable scales in dropped tails come from it. Keep the pile inside the scene at 390px; tails may lie slightly diagonal or overlap.
7. **Regrowth.** Growing back along the same path (as `tailEnd` does now) forms the curl last, which is what we want.
8. **Idle sway.** A sideways sway applied point by point bends a curl out of shape. Rotate the whole tail slightly about the vent instead, or fade the sway out before the curl.
9. **Framing.** The gecko is now shorter, so tighten `GEO` (move the ground up) and let the stage draw it bigger: in the study it gets about 1.27× bigger in the same tall frame. Keep the "Each tail holds" label clear of the curl; put it on the left if needed.

## Must hold

- Every scale is a real token; counts on the page match the scene.
- 60fps at 1440px with every token; works at 390px; reduced motion shows the end state with the bands, survivors and pile.
- Zero console errors; qa-tester before each push; judge review when done.
- Colours stay in the palette object; the species is still open.
