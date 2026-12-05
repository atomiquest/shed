> Stills only. Nothing is built, and the repo's `index.html` is unchanged. Every still is the real page (`index.html` at origin/main 6fde199, snapshot in `data/` at that commit) rendered in Chromium at deviceScaleFactor 2, from a patched copy in the designer's scratch (`r10/site/`; whole patch `r10/stills.diff`, made by `tools/patch.py` (round 9's, one line fixed for today's page), `tools/patch10.py` (poses) and `tools/patch10b.py` (trees); scripts `tools/cards.js`, `tools/trees.js`, `tools/overlap.js`, `tools/treelum.js`). Most stills are the reduced-motion end state. Every wallet is made up and labelled sample: each card says "A sample wallet, with made-up tokens" and "Sample data, not real figures", and carries the attribution lockup. Zero console errors in every render.

# Round 10 for atomiquest: fun poses (edit 19, reworked) and the trees (edit 15)

## 19. Poses with character (wallet card only)

The main scene and a wallet's scene keep the upright climber. Each pose is our own gecko (same body, head, eyes, toe pads, scales), posed by bending its spine and limbs; nothing is traced or copied.

**Files to open first:**
- `e19-sheet-fun-poses-60tok.jpg`: the six poses, default green morph ("Banded fern gecko"), 60 tokens (14 still trading, 46 dropped off).
- `e19-sheet-picks.jpg`: my four picks, side by side.

**Also here:**
- `e19-sheet-fun-poses-1tok.jpg`: the same six poses with 1 token. The token is a patch of 7, the 15b rule atomiquest approved.
- `e19-sheet-fun-poses-dark-60tok.jpg`: a dark new-morph base ("Leopard-spotted charcoal gecko", from edit 20's stills: bright red fill, deep red rim).
- `e19-sheet-fun-poses-60tok-greyscale.jpg`: the overview in greyscale.
- `e19-pose-<name>.jpg`: one sheet per pose. Top row: green with 1 token, then 60 tokens. Bottom row: charcoal with 1 token, then 60 tokens. `e19-pose-climb.jpg` is today's card, for reference.

### The six poses

1. **Push-up display** (`pushup`). This is a lizard's real display. The front legs are locked straight and planted wide, the hind legs crouch, and the eyes are wide open. Two small arcs by the head mark the bob. The view is from above, so the lift can only show as a shadow: the chest and arms throw a longer, separate shadow, lit from the side, onto a warm patch of sun. On the plain dark card the shadow doesn't read, which is why the sun patch is there.
2. **Licking its eye** (`lick`). This is true of giant day geckos: they have no movable eyelids and lick the eye clean. The head is turned hard over one shoulder, and the tongue curls out from under the snout and covers one eye. The other eye half shuts, the body curves into a C, and one hand comes up under the chin. The tongue is a muted rose (`#C48A82`, with a dark rim). It sits off the body and is far from the token rows. It is not the token red.
3. **Hanging upside down by one foot** (`hang`). The gecko hangs head down from a branch by one hind foot, stretched to reach. That leg is drawn over the branch, so the grip shows. The other hind leg dangles, the arms fling out, the head turns to look, and the tail swings up past the branch. The branch is clipped to the card's right part.
4. **Sprawled in the sun** (`sprawl`). This is basking. The gecko lies flat and nearly level, with its eyes shut (the page's own lid frames). The front legs flop out and back, the hind legs stretch back along the tail, and the tail lies loose with its curl eased open. It lies in a warm patch of sun on the bark.
5. **Waving its tail** (`wave`). The tail sweeps in a long, gentle S with motion arcs at the tip, and the head looks back at it. Real geckos wave their tails slowly when stalking or alarmed.
6. **The dramatic pose (ours)** (`drama`). This is the "JoJo" idea, drawn from our gecko's own anatomy, with nothing taken from the show. The body twists into a strong S, the head is turned sharply with the eyes narrowed, and one arm is flung up past the head with its toes splayed. The other elbow is cocked out with its hand at the flank, one knee is out, the other leg stretches back, and the tail sweeps the other way. A soft warm shaft of light falls behind it. The shaft is optional, and the pose reads without it (I tested both).

### Picks for atomiquest (three, plus a fourth)

1. **Licking its eye.** This is the most charming and the truest to the species, and it reads at thumbnail size because the pink curl over the eye is unmistakable. It also tells a fact people like to share.
2. **Hanging upside down by one foot.** It has the clearest silhouette on a card, because head down reads instantly, and the branch gives it a prop and a story.
3. **Sprawled in the sun.** It is calm and funny: eyes shut, limbs flopped, a warm glow. It also turns the card on its side, so a set of shared cards looks varied.
4. **The dramatic pose**, because atomiquest asked for it and it is ours. It is the weakest of the four at thumbnail size. The overhead arm and the S read, but from above a twist can't be as theatrical as it can from the front. If a fourth pose has to earn its place, take **push-up display** instead: it is true to life and reads once it has its sun patch.

**Not picked: waving its tail.** Without motion the S reads as "a wiggly tail" more than as a wave.

### Per pose: feasibility by 9 Dec, overlap risk, pose-lite fallback

The overlap check is `tools/overlap.js`, run with the pose laid as on the card, at 1 token and at 60. It has three measures:
- **fold:** the largest curvature x half-width along the spine (1 or more means the inside of a bend folds over itself).
- **cross:** scale pairs from distant parts of the body that land on each other (a tail crossing itself).
- **shrunk:** scales squeezed below 70% on the inside of a bend, and how many of those hold a token.

For no pose do any neighbouring scales overlap, and for no pose does a token's scale shrink or cross. The red and pale scales stay inside the outline in every still.

| Pose | Fold (where) | Cross | Shrunk (token) | Feasible by 9 Dec | Risk | Pose-lite fallback |
|---|---|---|---|---|---|---|
| Climbing (today) | 0.40 (tail curl) | 0 | 0 (0) | built | none | n/a |
| Push-up display | 0.40 | 0 | 0 (0) | yes, about 25 lines: the lifted shadow is an extra offscreen pass, plus the sun patch and arcs | none on the scales; the shadow is a card-only paint (the stills use `ctx.filter`, so the build needs a non-filter version for Safari before 18) | mirrored climber with the sun patch |
| Licking its eye | 0.92 (neck, at 0.11 of the body) | 1, in the tail curl, no token | 28 (0) | yes, about 20 lines: tongue path, one eye half shut | the neck bend sits near the limit (at a head turn of 0.75 it folded, 1.05, so it is held at 0.65); the inside of the neck crowds (28 skin scales shrink); the tongue covers one eye, never a token | head turned, no tongue |
| Hanging by one foot | 0.76 (neck) | 0 | 24 (0) | yes, about 15 lines on top of round 9's branch | the gripping leg is drawn over the tail base. A wallet whose filling end reaches the tail base could have a pale scale under that foot, so check that case or draw the leg under the tail. The branch is card-only | card rotated about 180 degrees (head down), no branch |
| Sprawled in the sun | 0.31 | 0 | 0 (0) | yes, about 10 lines (shut eyes and the sun patch) | the lowest of all. At 1 token the patch reads, but the gecko is smaller (the card fits it lying flat) | climber at -1.35 rad with shut eyes and sun |
| Waving its tail | 0.76 (neck) | 0 | 26 (0) | yes | an S across the dead-holding part of the tail moves the tail-end patches into a bend. The check passes, but a stronger wave folded and crossed in an earlier draft (107 crossings), so keep it as drawn | tail curled the other way (moves the dead patches, as round 9 said) |
| The dramatic pose | 0.85 (neck) | 0 | 28 (0) | yes, about 15 lines | an earlier draft put the hand-on-hip over the top band's red scales, so that hand now stays at the flank's edge, and no limb is drawn over the back. Arms at 1.5 x their length read as a reach, not new anatomy | mirrored plus head turned |

**Build notes for the coder (after atomiquest picks).** Everything rides on round 9's pose machinery: spine bends from an anchor, limb overrides, and the card's angle, mirror and branch. Round 10 adds:
- limbs drawn over the head (`POSE.top`) and toe spread per limb;
- `POSE.eyes`, using the page's existing lid frames;
- `poseFx()`: the tongue and the motion arcs;
- the lifted shadow (`POSE.lift`);
- the card's sun patch and the optional light shaft.

That is about 60 lines on top of round 9's 50. The order and the limit stand: pose-lite first, then the picked poses, each behind the overlap check, by 9 Dec.

## 15. The trees (five, quiet)

**Files to open first:** `e15-trees-1440.jpg`, `e15-trees-390.jpg` and `e15-trees-cards.jpg`. Each runs, in order: today, banana, palm, bamboo, mossy, forest light. The main scene is at the week's end (`?p=7d`), reduced motion, 1440 x 900 and 390 x 844. The cards show the 60-token sample wallet, climbing. Greyscale: `e15-trees-1440-greyscale.jpg` and `e15-trees-cards-greyscale.jpg`.

### The five trees

All five are true to the giant day gecko's northern Madagascar habitat: tree trunks, palms, banana plants and bamboo, basking in sun.

1. **Banana leaves** (round 9's pick). Big out-of-focus banana leaves at the edges, a few faint sun dapples, and leaf litter at the foot where the ends fall and the ants walk.
2. **Palm trunk.** A grey-brown trunk with fine lengthwise fibres and the uneven, gently bowed ring scars old fronds leave. The rings keep to the trunk's two sides and fade out across the middle, where the labels, their leads and the gecko are: there they would read as more band lines (first draft, discarded). At 390 the sides are narrow, so on phones it is mostly a plain fibrous trunk.
3. **Giant bamboo.** A dull olive-brown old culm with fine striae, a soft highlight down its round face, and two nodes with ragged sheath scars. Giant bamboo is wider than the gecko is long, so the scale holds. The nodes sit behind the head (3.5% down) and by the pile (90% down), never in the band or label zone.
4. **Mossy bark.** Today's bark with moss along a few fissures (kept away from the gecko), a knot hole right of the hips, a strip of peeled bark at the left, and litter. Round 9's lichen is dropped: it read as grey fuzz.
5. **Forest light.** The trunk's two edges show, and beyond them is out-of-focus forest: dark greens with a few warm openings. It is the only tree with a visible trunk edge. At 1440 there are about 100 px of forest each side; on phones there are slivers.

**Main page:** a different tree on each visit (a random pick, no data meaning). **A wallet:** the tree comes from its address with one more seeded draw in `morphOf()`, so the same wallet always gets the same tree, and the card matches the screen. In the stills the card paints the same tree as the scene (one function, `treeCanvas()`) behind the gecko, under a dark wash on the words' side.

### Per tree: cost, Safari, contrast, data risk

**Cost.** Every tree is painted once per resize into the background canvas (`paintBg()`), as the bark is today, so there is no per-frame cost. The card paints its tree once per card. Banana and forest light use `ctx.filter = 'blur()'`, which is missing before Safari 18. The fallback is to draw those layers at a quarter of the size and scale them up (about 4 lines, round 9's note). Palm, bamboo and mossy use no blur.

**Contrast.** `tools/treelum.js` measures WCAG luminance from every 7th pixel of the painted background. Today's bark is the baseline. A higher number means the gecko and the words stand out more.

| Tree | Background median / 95th / 99.9th percentile | Skin vs 95th | Pale vs 99.9th | Mute text vs 95th | Outline vs median |
|---|---|---|---|---|---|
| Today (bark, 2 leaves) | 0.021 / 0.032 / 0.044 | 3.42:1 | 7.22:1 | 7.17:1 | 1.25:1 |
| Banana | 0.021 / 0.026 / 0.051 | 3.72 | 6.71 | 7.81 | 1.25 |
| Palm | 0.021 / 0.024 / 0.036 | 3.81 | 7.91 | 8.00 | 1.25 |
| Bamboo | 0.022 / 0.026 / 0.039 | 3.70 | 7.66 | 7.77 | 1.22 |
| Mossy | 0.020 / 0.026 / 0.037 | 3.72 | 7.81 | 7.81 | 1.27 |
| Forest light | 0.017 / 0.025 / 0.050 | 3.74 | 6.81 | 7.85 | 1.31 |

These are the 1440 figures. At 390 they are within 0.1, except forest light: its pale against the 99.9th percentile is 6.19:1 there.

- For the bulk of the background (95th percentile), every tree is as quiet as today's bark or quieter. Only banana's and forest light's brightest spots (dapples and warm openings, 99.9th percentile 0.050 to 0.060) are a little lighter than today's 0.044, and none of them sits behind the gecko. The skin stands at least 3.4:1 clear of the background, and the pale of the fallen ends at least 6.2:1 clear of the lightest spots.
- The red scales sit on the gecko, never on the bark, so the bark never decides whether a red reads. The greyscale sheets agree.
- Litter uses only dark dead-leaf browns and one dull olive. No tree uses red, orange, pale or cream.
- The greens of bamboo and forest light are dark, low-saturation olives (luminance 0.02 to 0.03): never the gecko's green and never CoinGecko's brand green.

**Anything that could read as data:**
- **Palm rings and bamboo nodes** are horizontal lines like the band lines and label leads. Hence the rings fade out over the middle, and only two nodes sit outside the label zone. This is the one real risk; the qa-tester should look for it at every period.
- **Sun dapples** on the banana tree are soft round spots. If kept faint and blurred, they don't read as scales.
- **The knot hole** sits right of the hips, away from the labels.
- **Forest light's** warm openings are blurred circles at the edges.
- No tree carries any meaning, and the page should not hint that it does: no label, no legend entry.

### Picks for atomiquest

1. **Banana leaves**, as picked in round 9: the most "Madagascar", and quiet.
2. **Mossy bark**: closest to today, with life in it.
3. **Palm trunk**: the quietest of all and clearly a different tree, now that the rings stay at the sides.

Bamboo and forest light are good fourth and fifth trees. Bamboo needs its two nodes checked at every period. Forest light changes the most (a visible trunk edge) and is the only one where the 390 view differs a lot from 1440. With all five the page has variety; with three it is safe for 9 Dec.

**Build:**
- About 60 lines: `trunkOf()`, the per-tree branches in `treeExtras()`, and `treeCanvas()` for the card.
- 3 palette entries (`palm`, `culm`, `forest`) plus round 9's `dapple`, `moss`, `peel` and `litter`.
- `TREE` set from a random pick on load, or from the wallet's address in `morphOf()`.
- qa-tester: frame time unchanged (paint once), taps, phones, reduced motion, and the band-line check above.
