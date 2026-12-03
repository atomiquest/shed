# Spec: the hourglass gecko

Decided 2 Dec 2026 by atomiquest: study C from `docs/research/motion-study/`. The reference code (sample data only) is `docs/research/motion-study/hourglass.html`; the comparison with the other two studies is `index.html` in the same folder.

## What the visitor sees

1. **A gecko clinging head-up to bark** in a tall scene: text on the left and the gecko on the right on desktop; stacked on phones, with the gecko filling the screen. Keep the anatomy work already done (head, lidded eyes, legs, toe pads) and turn it upright.
2. **Launches appear at the hips.** Each scale is one real token from `data/snapshot.json`.
3. **Climbing.** While a token keeps trading, its scale climbs the back. Height shows how long it has lasted, on a log scale, with faint labelled bands across the back like growth rings: 1 hour, 6 hours, 1 day, 1 week, 1 month.
4. **Loosening.** Shortly before it stops trading, a scale goes pale and lifts (rule below).
5. **Falling.** When a token stops trading, its scale falls into the tail and settles in a random empty scale there (changed 2 Dec: random, not from the tip up).
6. **The drop.** When the tail is full it cracks at the base, drops to the foot of the tree with real-looking physics, lands wherever it lands and lies there; a fresh tail grows. Dropped tails pile up at the foot of the tree.
7. **The end beat.** Survivors sit at their height on the back; the pile lies at the foot. Next to the shoulders: the real number still trading. Next to the pile: the real number that dropped off. The headline sentence keeps its current fair-survival figures.
8. **Every scale is clickable:** on the body, in the tail and in the dropped tails, it opens the existing token card.
9. **The scrubber is the launch timeline** (kept from study A): dates along it, so you can still find which days left survivors.
10. **Wallet view:** the same scene with the wallet's tokens, the tail sized to the wallet.
11. **Attribution** stays right next to the scene.

## Data mapping

- Launch: `L`; drop-off: `D` (`null` means still trading). Age at playback time `T`: `T - L`.
- Height (changed 3 Dec, atomiquest: "we have so much space on the body left"): **evenly spaced bands.** At launch sits low on the back, just above the hind legs (the designer's call, 3 Dec, so every label sits between the legs); 1 hour, 6 hours, 1 day and 1 week sit at equal steps up the back (1 month too, in a wallet view whose window is long enough). Between two band lines, height is the log of age, so a scale still climbs smoothly and a group launched together still tightens into a bar as it ages. The top band, from the last line to the oldest age in the window, gets three quarters of a step (at least about half), so the top line and its label stay clear of the shoulders and front legs. "1 week" is labelled whenever the window spans more than a week (it does from 3 Dec). The labels stay clear of the back legs too. The upper back stays mostly empty, because almost nothing lasts past a day: that emptiness is the finding, and the labelled 1-week line is what makes it readable. Was: one log scale from the hips to the shoulders, which squeezed launch to 1 hour into the hips and left the upper back unlabelled.
- Old tails (3 Dec, atomiquest): the newest few dropped tails stay at the foot of the tree; ants carry older ones away scale by scale. Ants are small, dark bark-brown, never red or pale; the count by the pile stays the whole period's. Details: `docs/PLAN.md`, "Design edits from atomiquest", item 3.
- Period (3 Dec, atomiquest): the visitor picks Last day, Last week (default) or 2 weeks; only periods the followed launches fully cover are offered (2 weeks from about 10 Dec, a month not before about 26 Dec). The scene, its bands, the closing sentence, the legend counts and "Share this gecko" follow the period; nothing else does. Details: `docs/PLAN.md`, "Design edits from atomiquest", item 2.
- Playback: the whole window (decided 2 Dec, was 60 days) in about 30 seconds. The first day should run slower so climbing is visible; the designer decides the curve and labels the speed change.
- The window is the fair set, and the snapshot holds nothing else: every launch followed from birth since 1 Dec (`f: 1`, first sampled within a day of launch) plus a one-off backfill of the launches from the days before, sampled when 1 to 6 days old while every pool was still listed (`f: 2`). `window_start` is the backfill's first hour; `window_days` is a fraction (just under 6 on the first run with this method, about 18 on 15 Dec) and grows by one a day. `backfill_from`, `backfill_to` and `backfill_days` give the backfill's span, `week_from` and `month_from` the dates week-one and one-month figures can start. Both kinds are sampled at the same rate: 2 launches per launchpad per UTC hour (about 240 a day across five launchpads).
- The headline and launchpad rows use every token in the snapshot; the page needs no age cut for fairness any more.
- Liquidity can be unknown (`lq: 'unknown'`): CoinGecko reports about $0 for Meteora DBC pools and most DAMM v2 pools they move to. Such a token is judged by trading alone; when it is trading (`D` null), the page shows it apart from "still trading" and says why.

What the real data looked like in the old 60-day look-back snapshot (superseded on 2 Dec by the fair set; kept as the design's background; snapshot of 1 Dec, counted the way the page counts: 2,335 launches with `L` from 0 to 60): 2,258 dropped off and 77 were still trading. Of those that dropped off, 48% did so within an hour, 76% within 6 hours, 82% within a day and 90% within a week. The hour figure is mostly a rule, not a measurement: candles are 4 hours wide, and a token that never traded, or traded only in its launch candle, is given a drop-off one hour after launch (1,055 tokens, 47%). Don't quote it as a finding. So most scales fall from the lowest bands, and the few above "1 week" stand out.

## Rules (set by the data-analyst, 2 Dec 2026)

Numbers are from the snapshot of 1 Dec (21:49 UTC), the old 60-day look-back, counted the way the page counts: 2,335 launches with `L` from 0 to 60, of which 2,258 dropped off and 77 are still trading. The rules hold for the fair set; its numbers will differ.

### 1. Loosening

- **New field `S`** on every token, in days from `window_start` with 4 decimals, like `L` and `D`. The bar is in the snapshot as `loosening.share_of_peak` (0.1) and the floor as `loosening.min_candle_usd`.
- **Dropped off** (rule B, from 2 Dec): `S` is the end of the last 4-hour candle in which the token traded at least `loosening.min_candle_usd` ($1,000) and at least 10% of its own peak 4-hour volume, clamped so `L <= S <= D`. If no candle reached the floor, `S = L` (loose from launch). The old case "`S = D` if that was its last trading candle" is gone: under rule B a token can stay still trading for up to 20 hours after its last strong candle, until its trailing 24 hours fall under $5,000, and that lag now shows as loosening. The figures in this spec (lines 26, 30, 37, 52 and 69) are from the old $1,000 rule; refresh them from the first rule-B snapshot (`rule_check` and the log).
- **Still trading:** `S = null`. Survivors are never drawn loose. "For good" can't be known while a token trades; at 10%, 15 to 22 of the 77 survivors would otherwise look like they were dying.
- **What it gives** (estimated from `v`, see the fallback): of 2,258 dropped off, 845 are loose from launch (37%), 1,119 have no measurable phase (50%: they traded in one 4-hour candle or collapsed in their last one), and 294 have a measured phase (13%), 143 of them a day or longer. Median measured phase 20 hours. 4-hour candles set the limit: no phase can be measured shorter than 4 hours.
- **Why 10%:** a higher bar adds few tokens (50% gives 21% instead of 13%) but stretches the measured phase to a median of 65% of those tokens' lives (48% at 10%), which is no longer "shortly before". 5% drops the share to 8%.
- **On screen:** a scale is pale from `S`. It stays pale for at least 0.4 s of real time before it falls; if `S` is too close to `D`, the fall waits, never more than 0.4 s after `D`. One exception (atomiquest, 3 Dec, the designer's proposal): while a new tail is growing back, a token that stops waits pale on the back until its tail scale exists, then falls, so the new tail grows back clean. Counts still change at `D`, never at the fall. Its height stops at its age at `D` while it waits. After the first day of playback 0.4 s is about one day of data (about 1.6 hours during the slow first day), so only the phases of a day or more read as pale on their own; for the rest, the 0.4 s beat is the loosening. Counters count at `D`; show the end beat once the last scale has landed. When scrubbing, and with reduced motion, there is no beat; use data time only.
- **Fallback when `S` is missing** (snapshots made before this field, which used the $1,000 rule). For a token that dropped off, with bar = max(1000, 0.1 × `pk`): `ia` = last index of `v` at or above 1,000; `j` = last index at or above the bar.
  - `ia` < 0: `S = L`.
  - `j` ≥ `ia`: `S = D`.
  - `v` has fewer than 48 entries (one per candle): `S = max(L, D − (ia − j) / 6)`.
  - `v` has 48 entries (summed buckets): `S = min(D, L + (j + 1) × (D − L) / 48)`.
  - Still trading: `null`.
  This matches the script exactly on the 1,893 dropped tokens whose candles have no gaps. On the other 365 it gives a shorter pale phase, never a longer one.

### 2. Height

- (Superseded 3 Dec by evenly spaced bands, under "Data mapping".) `y = ln(1 + h) / ln(1 + H)`, from 0 at the hips to 1 at the shoulders. `h` is age in hours at playback time, `(min(T, D) − L) × 24`; `H = window_days × 24` (1,440 in the old 60-day window; about 140 on the first fair-set run, about 440 on 15 Dec). While the window is shorter than 7 days, the 1-week band lies above the shoulders, and the 1-month band until it is 30 days: the page must leave out or cap bands beyond `H` (designer's call).
- (Superseded 3 Dec by evenly spaced bands.) Bands as fractions of hips to shoulders: 1 hour 0.095, 6 hours 0.268, 1 day 0.443, 1 week 0.705, 1 month 0.905. The closest pair is 17 points apart, so no labels collide. The 1-month band sits 9.5 points under the shoulders; keep the "still trading" label clear of it.
- Deaths: 1,855 of 2,258 (82%) fall from the 1-day band or lower, 215 from above 1 week, 52 from above 1 month. 1,055 fall from exactly the 1-hour band: that is the one-hour rule above, so that stripe is a rule, not a measured time.
- Survivors at the end (77): 56 are under a day old (7 under an hour, 27 at 1 to 6 hours, 22 at 6 to 24 hours; 42 of the 77 are launches followed from birth in the last 12 hours). 2 sit between a day and a week, 9 between a week and a month (heights 0.75 to 0.89), and 10 above a month (0.91 to 0.98).
- Why `1 + h`: it spreads the bands evenly. A smaller offset lifts the hour band but squeezes the top; a larger one pushes the hour band down to the hips.

### 3. Tail size

- Computed, then stated on the page: tail = max(100, round(dropped / 6.5 / 50) × 50), where dropped counts the dead tokens in the scene. Today: 2,258 → **350**, so 6 drops and 158 tokens left in the last, partly filled tail.
- Why not a fixed number: the fair set grows by about 240 launches a day (2 per launchpad per hour). It starts at about 1,100 to 1,450 and may hold about 4,500 tokens by 15 Dec (the page keeps at most 4,000), and a fixed 350 would give over 10 drops. The formula gives 5 to 8 drops for anything from 500 to 8,000 dead tokens.

### 4. Wallet tail size

- Tail = max(5, ceil(n / 3)), where `n` is the wallet's launchpad tokens in the scene. Drops = floor(dead / tail).
- From 15 tokens up that is about floor(3 × share dead): a third dead drops the tail once, two thirds twice, all of them three times. A wallet more than half dead drops at least once from 8 tokens up; smaller wallets need 5 dead.
- A 30-token wallet with 78% dead (23 tokens): tail 10, 2 drops, 3 left in the tail. The sample wallet (24 to 37 tokens, about 78% dead) gives 2 drops.

### End beat

- Next to the shoulders: 77 still trading. Next to the pile: 2,258 dropped off. Both are counts of the tokens in the scene (`L` from 0 to `window_days`), so they always add up to the launches shown.
- The headline keeps fair survival, a different subset: 7 of 346 fair launches old enough to judge lasted a week (2.0%, shown as "1 in 49"). The figures don't conflict, but the sentence should make clear that "1 in 49" comes from the fair subset, not from the 2,258.
- Since the fair set (2 Dec) the scene is the fair set, so both counts and the headline come from the same launches; the headline's week-one figure needs launches at least 7 days old (from `week_from`). Tokens trading with liquidity unknown are neither of the two counts above: show them as their own number.

## Proportions: tapered tail with a curl (decided 2 Dec 2026)

atomiquest found the long thin tail too much for the head, then ruled out a swollen turnip tail (not every gecko has one). Picked from the proportion study: "Tapered tail with a curl", an ordinary gecko tail, thick at the base and tapering to a point, about as long as the body, with its thin end curled. Reference: `docs/research/proportion-study/index.html` (head `stout`, tail `taperCurl`, `relax`) and `ordinary-tail.png`. The study's numbers are in its own coordinates; below they are given as ratios so they carry over to `GEO`.

1. **Head and trunk.** The live head and trunk (`BODY`) are already close to the study's stout build: keep them. Make the legs sturdier: since 2 Dec atomiquest finds the front legs too thin. Give all four legs the stout build (the study uses 1.3× length, thickness and toe pads), with the front legs as thick as the hind legs.
2. **Tail length.** About 1.05× the body (snout to vent), measured along the centre line, curl included.
3. **Tail centre line.** Straight down from the vent for about 0.57× the body length, then a curl that turns toward the visitor's right and up: a log spiral starting at a radius of about 0.155× the body length, tightening by e^(−0.22) per radian, through about 320° (5.6 rad). The tip ends inside the curl, clear of the rest of the tail.
4. **Tail width** (replaces `tailW`), from the vent (0) to the tip (1), as a share of the hip width, with cosine easing between points: 0 → 1.00, 0.12 → 0.90, 0.40 → 0.66, 0.62 → 0.44, 0.85 → 0.20, 1 → 0.06. No bulge anywhere: it only gets thinner. The fleshy base (`SLV`) can go, or stay so slight that it reads as the base, not a swelling.
5. **Slots.** `CAP` slots fitted to the tail by `fitSlots`, filled in random order (see "Skin", point 6). The tail has a bit less room than today's (54 against 68 slots at the study's scale size), so with the same `CAP` the dead come out roughly 10% smaller across. Keep every dead scale easy to click: give small ones a hit area of at least 8 CSS px. Check the wallet view with a small `CAP` (5 to 10): if the dead all land in the thin curl and look too small, keep small dead scales clickable with the 8 px hit area.
6. **The drop, with physics** (changed 2 Dec by atomiquest: no neat stack). A full tail breaks off and falls under gravity with a random spin and a little sideways push, hits the ground or the tails already lying there, bounces once or twice, slides and settles at a random spot and angle along the foot of the tree. Tails can land across each other, so the pile looks like a real heap of shed tails. Seed every random choice by the tail's number and work out its whole fall once when the layout is built (a small rigid-body simulation against the ground and the top of the pile is enough), so playback, scrubbing and reduced motion always give the same pile; reduced motion shows only where tails end up. Keep the pile inside the scene at 390px and lower than the gecko is wide. While it falls, its curl relaxes: blend its centre line from the curled rest pose to a nearly straight line of the same length (the study bows it by about 4% of its length), keeping widths and slot positions along the length. Use the straight version for where it lies, so `PX`/`PY` and the clickable scales in dropped tails come from it.
7. **Regrowth.** Growing back along the same path (as `tailEnd` does now) forms the curl last, which is what we want.
8. **Idle sway.** A sideways sway applied point by point bends a curl out of shape. Rotate the whole tail slightly about the vent instead, or fade the sway out before the curl.
9. **Framing.** The gecko is now shorter, so tighten `GEO` (move the ground up) and let the stage draw it bigger: in the study it gets about 1.28× bigger in the same tall frame. Keep the "Each tail holds" label clear of the curl; put it on the left if needed.

## Skin: tiled scales, red for the living, pale for the dead (decided 2 Dec 2026)

atomiquest's pick from the illustrator's colour studies: the giant day gecko (`docs/research/art/2026-12-02-colour-study-giant-day-gecko.png`), covered in small, detailed tiled scales. Two ideas from atomiquest come with it: the dead take the exact place and shape of a scale in the tail, and the red markings on the back are the tokens still trading.

1. **The whole gecko is a tiled skin.** Body and tail are covered in small scales laid in rows across the body, each row staggered by half a scale, shaped as rounded hexagons with a thin darker line between them. Lay them out in the body's own coordinates (along × across) so they bend with the body and the curl and shrink where the tail narrows. Vary each scale's green slightly (seeded) between the three skin greens below, so it reads as texture. The head keeps its own decoration (the red stripe from nostril to eye); it is not on the height scale.
2. **A token still trading is one red scale on the back.** At its height (the log scale above), it takes a free scale in the row at that height, filling outward from the spine and alternating sides, so tokens of the same age line up across the back like the bars in the picture. If the row is full, it takes the nearest free scale in the rows just above or below, but never across a band line, so heights stay honest. As the token ages, its red moves up row by row. This replaces the oval body scales and fixes the knot of survivors from the review.
   - **Keep each token's sideways place as it climbs.** Give it its place across the back when it launches (outward from the spine, among the tokens launched around the same time) and keep it row after row; move it sideways only when that scale is taken, to the nearest free one. Then tokens launched together climb together as one shape, a bar thins out as its tokens die, and scrubbing the timeline moves whole patterns up and down the back instead of reshuffling scales every frame.
   - The log height scale does something nice here: a group launched over the same few hours is spread out while young (an hour and five hours are far apart near the hips) and tightens into a bar as it ages (a week and a week plus five hours sit almost on the same row). Let that show; don't force young groups into lines.
3. **No decorative red on the body or tail.** Every red scale is a token still trading, so the pattern is drawn by the data: plain green at the start of the playback, marked with red bars by the end.
4. **Loosening:** from `S`, the token's scale turns pale in place, same shape.
5. **Falling:** when the token stops trading, its pale scale lifts off as a flake, and the scale on the back turns green again. The flake falls and settles into a random empty scale of the tail (changed 2 Dec by atomiquest: random spots, not tip first), changing from its own shape into that scale's exact shape as it lands, so that tail scale turns pale. No oval drawn on top.
6. **The tail is a tiled skin of `CAP` scales**, fitted as `fitSlots` does now, and filled in random order: each dead token takes a random free scale, from a generator seeded by the token (for example its mint), so the playback, scrubbing and reduced motion always give the same tail. The tail fills like a speckled pattern that gets denser. Aim for exactly `CAP`; any extra scales sit at the base and stay green. A full tail is pale all over; then it drops. Dropped tails keep their pale scales, shapes and all, as they relax straight into the pile.
7. **Wallet view:** a wallet tail has a small `CAP`, and 5 to 10 scales would be huge. Keep the scales small and let each dead token fill a patch of neighbouring scales (scales ÷ `CAP`), patches in random places, seeded the same way.
8. **Clicks:** the nearest scale centre within 8 CSS px opens that token's card, on the back, in the tail and in the pile.
9. **Sizes:** body scales about the size of the tail scales at the tail base; the tail's scale size follows from `CAP`. Before choosing the size, the data-analyst reports the most tokens alive at once during the playback and the most in any one band, so every band has enough free scales.
10. **Speed:** precompute each scale's outline once per layout in the body's own coordinates; fill by colour in batches; draw dropped tails once into the pile canvas. 60fps at 1440px with every token.
11. **Red that everyone can see:** the picture's red is almost as light as the green, so people with red-green colour blindness would barely see the survivors. Fill survivor scales with the deep red and use the bright red only as a small highlight; check the scene in greyscale. One short line by the scene says what the colours mean: red still trading, pale stopped trading.

### Palette (giant day gecko)

Sampled by code from the picked picture (median-cut clusters per region), so they match it. They replace the placeholder palette in `SPECIES` / `const P`.

| Part | Colours |
|---|---|
| Skin, three shades of scale | `#7AA820`, `#709D18`, `#669114` |
| Red, survivors | fill `#8E2306` (lightness contrast 2.7:1 with the skin), highlight `#C13105` (the picture's red, 1.8:1 alone) |
| Pale, the dead | `#CDD68F`, shade `#ABC05E` |
| Bark, the ground | `#341F0F`, `#3B2311`, `#412612`, grain highlight `#5A471D` |
| Eye | iris `#C2AE30`, iris shade `#877616` |
| Toe pads | `#CDD490` |

The page's ground moves from the dark teal placeholder to the bark browns. The designer derives ink, muted text and lines from the bark and the pale. Checks: the skin green is hue 80°, saturation 0.85, value 0.62; CoinGecko's greens in the Brand Kit (`#4BCC00`, `#35AF00`) are hue 98° to 102°, fully saturated, so ours stays clearly a different, olive leaf green. Skin against bark: 4.6:1.

## Wallet gecko: every wallet gets its own pattern (atomiquest, 2 Dec)

When someone checks a wallet, they get a gecko with a pattern of its own, like the colour morphs real day geckos come in. The main scene keeps the standard giant day gecko.

1. **The same wallet always gets the same gecko.** Seed the pattern from the wallet address (for example a hash of it), never from the clock or `Math.random`, so a visitor can come back, compare with friends and share "my gecko". Different wallets look clearly different.
2. **The pattern never uses red or pale.** Red means still trading and pale means dead, on every gecko. The pattern lives in the green skin itself: other greens (from moss to lime), darker green markings, yellows and golds, blue around the eyes, darker or lighter toe pads. Check that red and pale scales still stand out on every morph, in greyscale too.
3. **Built from a few parts, so the combinations are many:** base green (5 or 6 shades), marking type (speckles, bands across the back, a stripe down each side, a net of darker scales, plain), marking density, an accent (gold flecks on the neck and shoulders, blue eye rings), and the tail curl's direction (left or right). (A "pale throat" accent was listed here until 3 Dec; dropped, since pale means dead.) Seed where each marking falls, scale by scale, from the address too: two wallets can share a name, but no two geckos look the same.
4. **A name for each gecko**, built from its parts in plain words, for example "Mossy banded gecko, gold-dusted". It goes on the wallet card and in the share text. Optional: one or two rare parts (say 1 in 50 wallets) to give people something to show off; rarity comes from the address only, never from holdings or money.
5. **The wallet card** shows the wallet's gecko with its name, the counts (launchpad tokens found, still trading, dropped off) and the share buttons from "Token card".
6. **Sample wallet:** the "Try a sample wallet" button shows a sample morph, labelled as sample.
7. **From the illustrator's morph sheets** (brief 5, 3 Dec: `docs/research/art/2026-12-03-wallet-morphs-calm.png` and `-bold.png`, with notes). Use them as a picture of the parts, not something to trace; the coder builds every pattern scale by scale on the tiled skin.
   - **Common parts, from the calm sheet:** speckled, banded, lined (a dark stripe down each side), mottled, plain; accents gold-dusted (flecks on neck and shoulders) and blue eye rings.
   - **Rare parts, from the bold sheet** (atomiquest decides how rare): gold head, blue collar, shoulder eyespots (black and blue rings), maze (worm marks), blue tail (the front half of the tail only), gold dots (head to hips only).
   - **Markings must read at the scene's size.** Shrunk to the site's scale, speckled, gold-dusted and plain with blue rings look nearly the same. So every gecko gets one marking that reads at that size (bands, lines, mottling, maze, eyespots, a gold head, a blue collar or tail); speckles and flecks only come on top of one.
   - **Nothing lighter than the base green on the tail.** The dead land as pale scales in the tail, so tail markings are only ever darker greens or the blue tail; light lime blotches, light maze marks and gold dots stop at the hips. On both sheets they ran down the tail, where they'd pass for dead scales.
   - **The red must win.** On the gold-dotted and maze geckos the red scales were harder to find. Keep busy markings quieter (lower contrast) across the back, where the living sit, and test every part with real wallet data, at 1,440 and 390 px and in greyscale.
   - **Names from the parts**, for example "Banded moss gecko", "Lined lime gecko, blue-ringed", "Gold-headed gecko, blue-tailed (rare)".

## Wallet: what it's for (atomiquest, 2 Dec: "add everything")

Checking a wallet should be worth doing more than once. Four parts, in this order:

1. **Your gecko**: the morph above, with its name, on a card you can share.
2. **The whole history, not just what you still hold.** Today the lookup sees only token accounts the wallet still has (Solana RPC). Add CoinGecko's Solana wallet trades (`/onchain/networks/solana/wallets/{address}/trades`, Analyst plan) so tokens the wallet bought and sold count too. Keep the RPC read: it also gives part 4.
3. **You against everyone.** Compare the wallet's launchpad tokens with the scene's, using the same rules: for example "Your launchpad tokens traded for a median of X hours; across all launches in SHED it's Y", and the share still trading after a week, yours against everyone's (the fair subset). Computed in code from the lookup and the snapshot; worded as what happened, never as advice. Say the comparison is SHED's own.
4. **What's still trading in your wallet**, read-only: the wallet's tokens in two lists, still trading (liquidity and last day's trading) and stopped trading (when it stopped). Under the second list: how many token accounts those tokens occupy and the SOL held in them as rent deposits, summed from the accounts' lamports in the RPC reply (plus its USD value from CoinGecko's SOL price), which closing the accounts would return. Plain facts: no "dead weight", no "you should".
5. **Later, only after the rest is done and reviewed: close accounts.** The visitor picks each token themselves (nothing preselected), sees its name, address, last trade and what they get back, and signs in their own wallet; one transaction burns what's left of that token and closes the account. Irreversible, so say so, and remember "stopped trading" is our label, not a fact about the future. This is a real Solana transaction.
6. **Stretch, only if everything else is finished by 12 Dec: mint your gecko** as a compressed NFT. Costs, storage and signing make it a big job; skip it rather than risk the rest.

## Token card (changes 2 Dec, atomiquest)

1. **The token's logo inside the scale.** The hexagon on the card shows the token's own image, clipped to the hexagon, with a red rim if the token is still trading and a pale rim if it stopped (and pale-tinted). The image URL comes from CoinGecko's onchain token data (`image_url` on `/onchain/networks/solana/tokens/multi`, which the script already calls): store it in the snapshot, and in the wallet lookup's reply. If there's no image, the API returns a `missing.png` placeholder, or the image fails to load, show the plain scale.
2. **The saved card image must still work.** A picture from another site drawn into a canvas blocks saving that canvas as an image. Load logos so the export still works (for example through a small same-origin image proxy in `api/` once we're on Vercel); until then, show the logo in the card on the page and leave it out of the saved image, never break the save.
3. **Share on X**, the main button: opens X's post composer with the post text and the site's link. X's composer can't take an attached image, so the link's preview image does that job later (Phase 2 share flow). There is no "Copy post text" button (removed 2 Dec, point 10): the text already goes into the X post, and Share image on phones carries it too.
4. **The contract address, with a copy button:** shown shortened (first 4 and last 4 characters) next to a "Copy address" button that copies the full mint and says "Copied".
5. **Say how alive "still trading" is.** CLAUDIA AI (2 Dec snapshot) reads "Still attached after 55 days, with $2.1K liquidity", but it passed the old $1,000 rule with one 4-hour window of $1,836 in the last day and $13 to $80 in the others. Rule B (2 Dec) no longer counts it as still trading; the card still states the last day plainly: liquidity and how much traded in the last 24 hours.

6. **A link to the token on CoinGecko** (atomiquest, 2 Dec): a "View on CoinGecko" link on the card when the token has a CoinGecko coin page (`coingecko_coin_id` from tokens/multi, which the script already calls; store it in the snapshot and the wallet reply), to `https://www.coingecko.com/en/coins/{id}`. Most launchpad tokens have none, so otherwise "View on GeckoTerminal", to its main pool: `https://www.geckoterminal.com/solana/pools/{pool}` (the snapshot's `p`). Both with `?utm_source=shed&utm_medium=referral`, opening in a new tab. Not in the saved card image.
7. **Names as the data has them** (atomiquest, 2 Dec): every name and ticker is shown unmasked, in the card, tooltips and the share text. Only invisible direction-control characters are removed (they change nothing visible; U+202E would reverse the text).
8. **Close with a cross** (atomiquest, 2 Dec, "it's obvious"): a × button in the card's top-right corner replaces the "Close" text button. Drawn in the card's own colours (pale on bark, as an inline SVG, not a font glyph or emoji), with `aria-label="Close card"`, a visible focus ring and a tap target of at least 44 × 44 px. Esc and a click on the backdrop still close the card, and focus goes back to whatever opened it.
9. **Copy and save the card as a picture** (atomiquest, 2 Dec). The picture is the 1,200 × 630 card canvas exactly as shown (the size X uses for a post image), as a PNG, with the logo and the attribution ("On-chain data powered by" + the GeckoTerminal lockup), which every card image must carry.
   - **Copy image**: `navigator.clipboard.write([new ClipboardItem({'image/png': blobPromise})])`, passing the promise straight in so Safari keeps the click. Then say "Copied. Paste it into your post." Hide the button where `ClipboardItem` doesn't exist.
   - **Save image**: downloads `shed-{ticker}-{first 4 characters of the mint}.png`. The ticker is cut to letters and digits for the file name only (fall back to `token`); the card itself still shows the name as the data has it.
   - **Phones**: where `navigator.canShare({files})` is true, a "Share image" button opens the phone's share sheet with the PNG and the post text, so it goes into X with the picture attached. It takes Copy image's place on phones.
   - With Copy image, the X flow on a computer is: Copy image, Share on X, paste. Say this in one short line under the buttons, not in a paragraph.
   - **Needs point 2's logo proxy first.** Live check, 2 Dec: both logo hosts (`assets.geckoterminal.com`, `coin-images.coingecko.com`) refuse cross-origin loading (`crossOrigin="anonymous"` fails for all three logos of a test wallet), so a card with a logo drawn straight from them can't be exported. Add `api/logo.js`: it fetches only `https://` URLs on `assets.geckoterminal.com`, `coin-images.coingecko.com` or `assets.coingecko.com`, follows no redirect to any other host, passes on only PNG, JPEG, WebP or GIF (never SVG, which could run script on our address), at most 2 MB, with `X-Content-Type-Options: nosniff` and `Cache-Control: s-maxage=86400, stale-while-revalidate=604800`. `loadLogo` loads every logo through it. Vercel's cache then also helps with the slow first logo (the logo timeout task).
   - If making the picture fails anyway, say "Couldn't make the image. Try Save image again." Never do nothing silently, and never export a card without the attribution.
   - Button order: Share on X (main), Copy image (Share image on phones), Save image; then the contract address row and the CoinGecko or GeckoTerminal link (point 6). One row at 1,440 px wide, wrapping cleanly at 390 px.
10. **Fewer buttons** (atomiquest, 2 Dec): "Copy post text" and "Open another token" are gone. The post text already goes into the X post (and into Share image on phones), and a second random token from inside a card isn't something a visitor came for; "Open a random token" on the page stays. The card keeps three actions and the ×.

## Must hold

- Every scale is a real token; counts on the page match the scene.
- 60fps at 1440px with every token; works at 390px; reduced motion shows the end state with the bands, survivors and pile.
- Zero console errors; qa-tester before each push; judge review when done.
- Colours stay in the palette object (the giant day gecko palette above).
