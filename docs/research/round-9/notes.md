> Kept here: the side-by-side stills and sheets as smaller JPGs (`e15-`, `e19-`, `e20-` prefixes stand for the designer's folders), and the contrast table. The single stills, the patched page (`stills.diff`) and the render scripts stayed in the designer's scratch. Stills only: nothing is built until atomiquest picks. Every wallet in them is made up and labelled sample.

# Review round for atomiquest: design edits 15, 19 and 20 (stills only)

Nothing in the repo changed and nothing is committed. Every still is the real page (`index.html` at origin/main c21ed90, data of 4 Dec 21:01 UTC) rendered in Chromium at deviceScaleFactor 2, from a patched copy in `site/`. The whole patch is `stills.diff` (106 added lines; `tools/patch.py` makes it from `index.base-hooked.html`). It adds a read-only `window.__r9` hook so the scripts can drive the page. Every wallet in these stills is a made-up sample wallet, and every card says "A sample wallet, with made-up tokens" and "Sample data, not real figures". No console errors at 1,440 or 390, with or without reduced motion. Most stills are the reduced-motion end state. A played run (`tools/motion.js`) gives the same frame times before and after (headless median 16.7 ms).

Scripts: `tools/e15.js`, `tools/e19.js` (+ `tools/poses.js`), `tools/e20.js`, `tools/e20cards.js`, `tools/contrast.py`, `tools/sheet20.py`, `tools/sheets.py`.

---

## 15. A bigger gecko, bigger marks for few tokens, a richer tree

**What is wrong now** (`before/`, `e15/before-*`): at 1,440 the scene is limited by height, not width. The stage is 629 x 838 CSS px, the scene 520 x 1,047 units, so k = 0.80 and the gecko uses about 29% of the stage's width. A red scale is about 6 CSS px. At 390, k = 0.67 (the width would allow 0.75). In the 11-token wallet (1 still trading, 10 dropped off), the one red token is a single scale in the top band, while its dead lie on the ground as patches 5 to 6 scales across (`e15-before-wallet11-1440.jpg`).

### 15a. Bigger
- **Stills:** `e15-compare-size-1440.jpg` and `e15-compare-size-390.jpg` (before | after). The first screen is in `e15-before-main-1440-viewport.jpg` and `e15-after-main-1440-viewport.jpg`.
- **After:** at 1,440 the stage is 1.25 x (100svh - 62px) tall, so k = 1.00 (25% bigger). At 390 the stage is as tall as the scene at full width (100vw x 1047/520), so k = 0.75 (12% bigger), and the gecko fills the phone's width. The body's proportions are unchanged. Band labels and red scales scale with it.
- **Build:** 2 CSS lines (`.stage` height for desktop and for the `max-width:860px` block). The 1,047/520 ratio goes in a CSS variable set once in `build()`. About 4 lines.
- **Risks:** at 1440 x 900 the foot of the tree, with its "N dropped off" number and the pile, is below the fold until the visitor scrolls about 200 px (see the viewport still). The playback still starts at 50% visibility. Check the `scrollIntoView({block:'center'})` calls (wallet lookup, timeline) and the demo video's framing. The phone is 81 px taller than now.
- **Alternative not drawn:** 1.45 x the viewport height (k about 1.16) makes the bands easier to read but almost never shows head and pile together.

### 15b. Few tokens, bigger marks
- **Stills:** `e15-compare-wallet11-1440.jpg` and `e15-compare-wallet11-390.jpg`. Each shows three versions: today's single scale, a bar of 3 (the scale and its two neighbours in the row), and a dot of 7 (the scale and its 6 neighbours). On the cards: `e19/card-*-1tok.png`.
- **The rule:** a token's mark is a patch of scales, picked from how full its busiest band gets:
  - **7** if that band's tokens x 7 fill at most 30% of its whole scales;
  - **3** if x 3 fill at most 30%;
  - otherwise **1**.
  The patch never crosses a band line and only uses free, uncut scales. A scale never holds two tokens; a token may hold a patch, as the dead already do in a wallet's tail end. Height still means age: the patch is centred on the token's row and reaches at most one row up or down, inside the band. The main scene always gets 1 (hundreds of tokens). The 11-token wallet gets 7. The 60-token sample wallet (14 still trading, all in the top band) gets 1.
- **What I learned:** with 14 tokens in one short band, bars of 3 merge into one solid block (an early still, since removed). That is why the rule looks at how full the band gets and not at the token count.
- **Build:** about 15 lines.
  - `autoMark()` from the busiest-band count `tiles()` already samples for `SKIN` (the stills use the end state).
  - `placeTokens()` holds the patch when it places the token (4 lines), so the next token keeps a scale of skin away.
  - `skinTiles()` already draws a held scale as its token's.
  - Keep `SX/SY/CS` at the centre and give `pick()` the patch's radius (3 lines).
  - Move the patch with the gliding centre during play (5 lines).
- **Risks:**
  - Patch scales must glide as one piece. In the stills they are static; played, today's per-token glide would jitter them.
  - Edit 11's (a) dots-and-bars cost must count a patch as taken.
  - A mid-size wallet sits on the 3-or-1 edge and may change size between data refreshes. Decide the size once per wallet lookup.

### 15c. The tree (quiet)
- **Stills:** `e15-compare-trees-1440.jpg`, `e15-compare-trees-390.jpg` and `e15-compare-trees-wallet11-1440.jpg` (today | 1 | 2 | 3). Single stills: `e15/tree{1,2,3}-*.png`.
  1. **Sun through the canopy:** soft dapples of sunlit bark in clusters, two blurred leaves at the corners, leaf litter at the foot.
  2. **Old bark:** moss in a few fissures, lichen crusts (round grey-green flecks, never hexagons), a knot hole right of the hips, litter.
  3. **Banana leaves:** big out-of-focus banana leaves at the edges instead of the two flat leaves, a few dapples, litter at the foot where the ends fall and the ants walk.
- Busy things keep to the free bark: left of the band labels and right of the "still trading" label. Litter uses dark dead-leaf browns and one dull olive, never red, orange or pale.
- **Build:** about 25 lines in `paintBg()` and 7 palette colours. Painted once per resize, so there is no frame cost.
- **Risks:**
  - `ctx.filter = 'blur()'` is missing before Safari 18. Fallback: draw the leaves at a quarter of the size and scale them up (about 4 lines).
  - At 390, tree 3's right leaf passes behind a hind leg and the tail. It is behind the gecko and dark, but it is the busiest spot.
  - The lichen of tree 2 reads as grey fuzz at 1x.

**Recommendation for 15:**
- 15a as drawn (25% at 1,440, 12% at 390).
- 15b with the automatic 7/3/1 rule.
- Tree 3 (banana leaves, out of focus) with tree 1's dapples kept as faint as in tree 3, plus the litter. Tree 2's knot hole is optional; skip the lichen.

---

## 19. Wallet card poses (card only; the scene keeps the upright climber)

- **Stills:** `e19-sheet-poses.jpg` (rows: climbing, hanging by one hand, displaying; columns: 1 token, 60 tokens). Single cards are 1200 x 630: `e19-card-{climb,hang,rear}-{1,60}tok.jpg`.
- The "Change pose" button in the dialog: `e19-dialog-change-pose-1440.jpg` and `-390.png`. It sits after Save image in the existing row; the label shown is a placeholder.
- All use one morph (the sample key) and the same made-up wallets. The attribution lockup and the sample labels are on every card.

**The poses** (all our gecko: the same body, head, lidded eyes and toe pads, posed by bending its own spine and limbs; nothing traced or copied):
1. **Climbing:** today's card, on the diagonal.
2. **Hanging by one hand:** the left hand grips a branch above the head, the arm stretched to 1.75 x its length. The head is turned away from the arm, the other three legs dangle, and the tail hangs with a slight counter-bend. The branch sits behind the gecko and is clipped to the card's right part, so it never runs behind the words.
3. **Displaying** (the "JoJo" idea as a lizard's own display): an S through the body, one arm flung up and out with splayed toes, the other elbow out with its hand at the waist, one knee raised, the tail swept wide, the head cocked over the shoulder. The spec's view is from behind, on a tree, so an arm can't cross in front of the body. That is why the second arm is akimbo and not across the chest.

The morph's colours and pattern, and its red and pale scales, ride on every pose. The skin is laid in the body's own coordinates, so it bends with the spine.

**Pose-lite** (the 9 Dec fallback): `e19-sheet-pose-lite.jpg` shows climbing as today | mirrored | another angle | tail curled the other way | head turned | mirrored + angle + head. Single cards: `e19/lite-*.png`. For a mirrored gecko the card's leaf moves to the bottom-right corner, because the head lay under it.

**How it would be built:**
- `POSE` (bends, leg angles, head turn) applied in `pose()`: re-lay the spine from an anchor with extra bends, keeping every segment's length (about 12 lines).
- A leg override in `legs()` (4 lines). `HK` (the inside-of-bend shrink) for the whole body when posed (2 lines).
- `geckoShot()`: head turn and wider margin (2 lines). Card angle, mirror and branch in `drawWalletCard()` (about 15 lines).
- The button: state (the address picks the start pose with one more seeded draw), a `change-pose` GoatCounter event, and redraw plus `makePng()` (about 10 lines).
- About 50 lines in all. Pose-lite alone is about 15 (mirror, angle and head are card-only; the curl needs the wallet's tail re-laid, see the risks).

**Risks:**
- Where a pose bends the body tighter than the neck ever does, the inside scales shrink to 0.45 and crowd. That is visible at the displaying pose's neck and in the hanging pose's tail bend. The spec's overlap check (no two scales overlap, no corner outside the outline) must be re-run for each pose before shipping. The stills were not checked for overlaps.
- A stretched arm (1.75 x) is a stretched limb, not new anatomy. It reads as reaching, but a sharp-eyed viewer may see a long arm.
- "Tail curled the other way" re-lays the tail, so the wallet's tail-end patches move to other scales. Counts are unchanged, but it is not the same picture.
- At 1 token, the card's red is easy to see only with 15b's bigger mark.

**Recommendation for 19:**
- **8 to 9 Dec:** build pose-lite first; it is mostly the card transform, so it is safe. Use mirrored, another angle and head turned, and leave out the curl flip.
- **If there is time:** add hanging by one hand (the cleanest of the full poses) and displaying, each behind the overlap check.
- **If the check fails on 9 Dec:** ship pose-lite only, as the plan says.

---

## 20. More morphs

- **Sheets:**
  - `e20-sheet-morphs-20tok.jpg`: a 20-token wallet with 15 still trading and 5 dropped off. It sheds no end, so the original tail shows its markings to the tip.
  - `e20-sheet-morphs-60tok.jpg`: a 60-token wallet with 14 still trading and 46 dropped off. Its end has regrown plain, as the spec says.
  - The same in greyscale: `e20/sheet-morphs-*-greyscale.png`.
- **Cards:** `e20-sheet-cards.jpg` (lavender leopard, starry, aurora).
- **The scene at 390:** `e20-compare-scene-390.jpg`. The markings read at the scene's size.

**New bases:**
- **Light:** lavender, electric blue (after the electric blue day gecko), blue-grey (tokay), golden (leopard gecko yellow), tan (crested).
- **Dark:** charcoal, melanistic black.
- Existing greens stay.

**New patterns:** leopard-spotted, dalmatian, pinstriped, tiger-banded, harlequin (diamonds), chevroned, peacock-eyed (eyespots and blue flank dashes), gold-spotted.

**Rare:**
- **Starry:** old-gold six-point stars on charcoal.
- **Aurora:** bands from purple through blue to teal on charcoal. "Aurora" is a working name; the storyteller names it. There is no Solana logo or name on the gecko.

**Names, field-note voice** (on the sheets): "Lavender leopard gecko, pinstriped", "Electric blue chevroned gecko", "Blue-grey tokay gecko, gold-spotted", "Golden leopard gecko", "Golden tiger-banded gecko", "Tan dalmatian gecko", "Tan harlequin gecko", "Melanistic harlequin gecko", "Charcoal peacock gecko", "Mossy pinstriped gecko", "Starry gecko (rare)", "Aurora gecko (rare)". The names borrow morph names, not species: the gecko is still SHED's day gecko.

**Two rules the stills needed** (both drawn; both need atomiquest's OK):
1. **Dark skins wear the bright red.** A skin can be as light as the green and lighter than the red (luminance 0.24 to 0.32; the deep red #8E2306 fill), or much darker than the red (luminance under 0.027). The dark case uses the palette's bright red #C13105 as the fill, with the deep red as its rim. Anything in between can't keep the red 2.4:1 apart in greyscale. Both reds are the palette's own, and red still means still trading. On dark skins every mark on the back is held under that luminance, as `quiet()` does for light skins.
2. **On dark skins the tail may carry mid-tone marks** (slate, old gold, the aurora bands), up to the blue tail's lightness and at least 2:1 from the pale. Today's rule says "nothing lighter than the base on the tail", which would leave a charcoal tail blank.

Also: the quiet zone on the back now reaches one scale beyond the token rows. Without that, a bright band on the neck touched the top row of reds (the aurora's first card). This changes existing morphs' gold heads and blue collars by one row.

**Contrast check** (`tools/contrast.py`, every colour the morph actually lays on the gecko in both renders, against the palette's red and pale):
- **Greyscale:** the WCAG luminance ratio.
- **Colour:** CIEDE2000.
- **Deutan:** CIEDE2000 after a deuteranopia simulation (Machado 2009, full strength).
- **Pass marks:** no worse than the standard giant day gecko the main scene wears:
  - red against every back colour 2.35:1;
  - pale against every tail and back colour 1.8:1, the pale shade 1.35:1;
  - every colour difference at least 15.
- Also checked: no red, orange, pink, cream or white in any skin, by hue and saturation. None of the morphs uses CoinGecko's greens (#4BCC00, #35AF00; hue 98 to 102). The aurora's teal is hue 163.

| Morph | Red | Red vs back skin: grey / colour / deutan | Pale vs tail: grey / colour / deutan | Pale shade vs tail: grey | Pale vs back: grey | Red, orange, pink, cream or white in the skin | Passes |
|---|---|---|---|---|---|---|---|
| Lavender leopard gecko, pinstriped | deep red fill | 2.4:1 / dE 42.5 / dE 47.6 | 1.97:1 / dE 52.2 / dE 43.9 | 1.83:1 | 1.97:1 | none | yes |
| Electric blue chevroned gecko | deep red fill | 2.41:1 / dE 50.7 / dE 51.4 | 1.99:1 / dE 50.9 / dE 49.2 | 1.84:1 | 1.99:1 | none | yes |
| Blue-grey tokay gecko, gold-spotted | deep red fill | 2.41:1 / dE 39.9 / dE 28.1 | 1.97:1 / dE 35.6 / dE 35.7 | 1.83:1 | 1.97:1 | none | yes |
| Golden leopard gecko | deep red fill | 2.4:1 / dE 39.4 / dE 20.7 | 1.95:1 / dE 19.7 / dE 17.2 | 1.8:1 | 1.95:1 | none | yes |
| Golden tiger-banded gecko | deep red fill | 2.4:1 / dE 39.4 / dE 20.7 | 1.95:1 / dE 19.7 / dE 17.2 | 1.8:1 | 1.95:1 | none | yes |
| Tan dalmatian gecko | deep red fill | 2.42:1 / dE 29.6 / dE 22.2 | 1.95:1 / dE 23.5 / dE 15.9 | 1.81:1 | 1.95:1 | none | yes |
| Tan harlequin gecko | deep red fill | 2.42:1 / dE 29.6 / dE 22.2 | 1.95:1 / dE 23.5 / dE 15.9 | 1.81:1 | 1.95:1 | none | yes |
| Melanistic harlequin gecko | bright red fill | 2.41:1 / dE 37.8 / dE 35.8 | 4.5:1 / dE 55.0 / dE 54.0 | 4.16:1 | 8.86:1 | none | yes |
| Charcoal peacock gecko | bright red fill | 2.42:1 / dE 36.0 / dE 37.2 | 3.21:1 / dE 49.5 / dE 50.9 | 2.97:1 | 8.87:1 | none | yes |
| Mossy pinstriped gecko | deep red fill | 2.4:1 / dE 51.3 / dE 19.4 | 1.94:1 / dE 17.9 / dE 17.6 | 1.8:1 | 1.94:1 | none | yes |
| Starry gecko | bright red fill | 2.42:1 / dE 34.0 / dE 33.8 | 2.49:1 / dE 26.5 / dE 22.7 | 2.3:1 | 8.87:1 | none | yes |
| Aurora gecko | bright red fill | 2.45:1 / dE 36.0 / dE 37.2 | 2.15:1 / dE 27.9 / dE 25.0 | 1.99:1 | 9.0:1 | none | yes |
| Giant day gecko (the main scene, baseline) | deep red fill | 2.35:1 / dE 54.5 / dE 18.5 | 1.83:1 / dE 17.9 / dE 17.0 | 1.4:1 | 1.83:1 | none | yes |

Weakest: golden (pale against its tail 1.95:1, colour 19.7, deutan 17.2), tan (deutan 15.9) and mossy (deutan 17.6). All are at or above the standard gecko's own figures (1.83:1, 17.9, 17.0).

**How it would be built:**
- **Palette:** the new bases, old gold, slate, the aurora bands and their quiet back versions in `P.morph` (about 10 lines).
- **`morphOf()`:** the dark flag, `QD()` (the dark-skin quiet mix), each morph's own grout and outline colours (today every morph uses the green's), and names (about 15 lines).
- **`paintMorph()`:** one to two lines per pattern (about 15).
- **Drawing:** the red swap in `skinTiles()` (1 line), the grout and outline in `draw()` and `legs()` (3 lines).
- **Contrast test:** `tools/contrast.py` as a dev script run on every base x pattern.
- About 60 lines in all.

**Risks:**
- **Same wallet, same gecko, but only from now on.** Adding bases to the draw changes the base of most existing addresses once. That is fine before the X post (10 to 12 Dec), not after.
- **Dark morphs lose two dark signals:**
  - The band lines across the back (`P.band`, a dark green) all but vanish on charcoal and black, so they need a lighter line there.
  - The "dark edge: warning signs" contour (`P.warn`) is invisible on dark skin. It needs a light-ish ring on dark morphs, and the legend must say so.
- **The aurora breaks** "no neon on black, no purple gradients" on purpose. It is dimmed across the back where the reds sit, so the red still wins (2.45:1).
- **It is not Solana's exact hex:** #14F195 is as light as the pale (luminance 0.65), so the teal end is darkened to #0FA07A.
- **Tan sits near orange's hue** (33 degrees, saturation 0.41). The check passes it as tan, but it is the closest base to the line.
- **Rarity:**
  - The odds are atomiquest's call. Suggested: starry 1 in 60, aurora 1 in 250, both from the address only.
  - Starry and aurora are drawn as main patterns. In the build they are rare parts that override the base and the marking.

**Recommendation for 20:**
- Build all seven bases and the eight patterns with the two rules above, plus starry and aurora as rare parts.
- Fix the band line and the warning edge for dark skins in the same change; without that, don't ship charcoal and black.
- If time is short by 9 Dec, drop melanistic black first (closest to charcoal), then dalmatian (closest to leopard).

---

## Edit 11 in these stills
The back keeps today's placement in every still (edit 11's (a) dots and bars is not built here). 15b's patches are the few-token end of the same idea:
- a lone token becomes a dot;
- a few tokens become bars;
- many tokens become single scales.
The tail's per-end patterns (rings and chevrons, changing from end to end) are not drawn here. The morphs' own tail markings stay under the dead's pale, as the sheets show.
