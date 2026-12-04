> Kept here: the side-by-side `compare-*.jpg` stills (made smaller from the designer's PNGs). The per-pattern stills, `d11.html` and `patterns.diff` that the notes name stayed in the designer's scratch. Stills only: nothing is built until atomiquest picks.

# Design edit 11: patterns, stills only

Nothing in the repo changed and nothing is committed. Every still is the real page (`index.html` at origin/main 44b4d71, data of 4 Dec in `/home/user/shed-c4`) rendered in Chromium at deviceScaleFactor 2. My copy changes only which free scale a red token takes on the back and the order in which the tail end's slots are handed out. The switches are `?back=a|b|c|c2` and `?tail=d|e` in `d11.html`, and the whole change is in `patterns.diff`. The diff also has two things for these stills only: a read-only `window.__d11` hook for the screenshot script, and `?many=1`, a larger made-up sample wallet (140 tokens, 46 still trading) for the "about 50" case. The page labels it sample, like the normal one.

**What the data allows.** On the week of 4 Dec the gecko ends with **5** red scales. The most at any moment is **about 40**, around day 4.25 (the back then also carries about 140 pale ones that are loosening). A scale's height is its age, so a pattern can only choose where a token sits *across* its row. It follows that:

- with 1 to 5 red scales, every pattern looks alike: single dots (`compare-back-week-end.jpg`);
- a pattern shows once a band is roughly 10 to 50% red: mid-week, and in wallets (`compare-back-midweek-1440.jpg`, `compare-back-wallet6.jpg`);
- a full band is a solid block under any rule (the top band of the 46-red wallet).

The tail is different: the dead fill the end one slot each, up to 701, so tail patterns read at every fill.

**Checked for every still (hook counts):** each token on the back has a scale, and none is hidden (placed = due in every run). No tail slot is used twice. Cycle sizes and every count on the page match today's: 3,769 dropped off, 5 still trading, ends of 701. There were no console errors at 1,440 or 390, with or without reduced motion.

## Back (red scales, still trading)

Files per pattern X: `X-week-end-1440.png` (end of the week's playback), `X-midweek-1440.png` (paused at day 4.25), `X-back-crop-midweek.png` (close crop), `X-midweek-390.png` and `X-week-end-390.png`, `X-wallet-1440.png` and `X-wallet-390.png` (button "Try a sample wallet", 6 red), `X-wallet46-1440.png` and `X-back-crop-wallet.png` (46 red, made up), and `X-midweek-scrubbed-1440.png` and `X-wallet46-reduced-motion-1440.png` (the reduced-motion picture). Side by side: the `compare-back-*.png` files.

Touching red pairs, summed over 27 moments of the week (scrubbed): **today 37, a 206, b 341, c 110, c2 121**. In the 46-red wallet: 75, 78, 89, 85, 64. A shape is made of red scales that touch, so every pattern gives up some of today's spreading. Each red scale keeps its line of skin round it (0.86 of the cell), so touching scales stay countable.

**(a) Dots and bars.**
- *Assignment:* lanes collapse to two columns, one either side of the spine at half the back's half-width. A token's lane is its column's centre or half a scale either side. Its side alternates by launch order when the places tie, so one launch on its own still pairs with the next. A free scale costs its distance from the lane. A scale next to one or two reds costs less, so dots of two or three form, and one next to three or more costs more, so blobs stop growing. The climb rule is today's.
- *How it reads:* with 1 red, one dot off the spine. With 6 (`compare-back-wallet6.jpg`), two pairs, one either side, like the giant day gecko's paired dorsal marks. With 40 mid-week, two dotted lines down the back. With 46 in a wallet, a full band splits into two bars with a green line down the spine (`a-back-crop-wallet.png`).
- *Cost:* about 5 lines (the lane table, the cost function, one tie-break in the place assignment).
- *Risks:* 5.6 times today's touching pairs. A tap 2 to 3 px off on a phone opens a neighbour more often inside a dot. Reduced motion reads as well as the played run.

**(b) Dashed stripe.**
- *Assignment:* every lane is the spine or half a scale off it. A scale next to a red in the row above or below costs less, a same-row neighbour slightly more. Tokens of nearby ages stack along the midline into dashes, broken where no token has that age.
- *How it reads:* with few reds, a short dash on the spine. Mid-week, a dashed line down the middle (clearest in `b-midweek-scrubbed-1440.png`). In a full band, a broad central block.
- *Cost:* about 2 lines.
- *Risks:* the most touching pairs (9 times today's), and it packs the pale loosening scales into a central blob too. It is the plainest of the three, close to a "racing stripe".

**(c) Cross bars, honest rows.**
- *Assignment:* lanes run outward from the spine one whole scale apart. A same-row red neighbour costs less and an other-row one more. A token already one row below its height may stay there if a red sits beside it in that row (today's climb already allows one row behind).
- *How it reads:* bars need tokens of the same age, and in the week those are rare, so it looks almost like today. With 6, a small clump on the spine.
- *Cost:* about 4 lines.
- *Risks:* little visible gain. The played run and the reduced-motion picture differ a little more than today.

**(c2) Bar rows. This one bends a rule; I drew it only so you can see the trade.**
- *Assignment:* within its band a token sits only on every third row, so bars form across the back with green rows between them. When a bar row is full, the token takes the nearest row in the same band, so none is hidden.
- *How it reads:* the most lizard-like bars: one clean bar of 6 in the sample wallet, rows of bars in the 46-red wallet and mid-week.
- *Cost:* about 5 lines.
- *Risks:* height inside a band is no longer exact age, only the band is (up to a row either side). A token climbs in jumps of three rows. That needs your OK and the data-analyst's, and the spec's "Height" rule changes.

## Tail end (pale scales, dropped off)

Files per pattern X: `X-week-end-1440.png`, `X-week-end-390.png`, `X-tail-crop.png` (13%, 36% and the week's end), `X-part-full-13-1440.png` and `X-part-full-36-1440.png` (whole gecko, part-full), `X-last-day-1440.png` (108-scale ends on the curl), and `X-week-end-reduced-motion-1440.png`. Side by side: `compare-tail-part13.jpg`, `compare-tail-part36.jpg`, `compare-tail-end.jpg`, `compare-tail-last-day.jpg` and `compare-tail-390.jpg`.

**What both share.** The end's whole scales are split into bands 3 rows deep, counted from the break plane, and every second band is a mark. The k-th token to stop takes the k-th slot of a fixed order:

1. mark bands first, one whole band at a time, in a random band order seeded by the end's number;
2. then the bands between, the same way.

Inside a band, scales fill in seeded random order. One token still takes one whole scale. The end holds exactly CAP and breaks when every whole scale is pale, as today, so the drop rule, N and every count are unchanged.

How it fills as N grows:
- **Few dead:** one partly filled band, and from about 20 on one or two crisp bands.
- **At 13% (93 of 701):** three or four bands scattered along the end.
- **At 36%:** a fully banded tail.
- **At 50%:** every mark band is full.
- **50 to 100%:** the gaps fill band by band until the end is solid pale and breaks.

The playback and the reduced-motion picture give the same tail, because the order is fixed by when tokens stopped.

**(d) Rings.** Bands straight across the tail, as on a young leopard gecko's tail.
- *How it reads:* the clearest pattern at every size. It reads at 390 (`compare-tail-390.jpg`) and on the last day's short curl ends (`compare-tail-last-day.jpg`).
- *Cost:* about 10 lines (one ordering function and three changed lines in `schedule()`).
- *Risks:* on the curl the inner side's scales are small, so a ring there looks like a wedge, which is fine. The dead now sit side by side within a band, as they already do at a full end, so phone taps 2 to 3 px off open a neighbour about as often as today's full end.

**(e) Chevrons.** The same bands bent into a V pointing at the tip: each scale's band moves 0.9 rows per row-width it sits out from the middle.
- *How it reads:* the most "designed" look on the straight part of the tail, and it gives the tail a direction. On the curl and on the last day's small ends the V's arms shorten into blotches.
- *Cost and risks:* the same as rings, plus one constant.

## Recommendation

**Back: (a) dots and bars.** It is the only back pattern that changes what the gecko looks like at the counts we actually have: 6 in the sample wallet, about 40 mid-week. It is the giant day gecko's own marking: red dots and bars either side of the back. It keeps every height exact and today's climb rule, and costs about 5 lines. (c2) makes the boldest bars, but only by bending height inside a band, so I would not take it without the data-analyst. With 5 red at the end of the week, no back pattern will change the closing still, and the demo should not promise it does.

**Tail: (d) rings.** It reads at every fill (13%, 36%, the week's end), on a phone and in the last day's short curl ends. It costs about 10 lines and touches no count or drop rule. The rings are 3 rows deep, as a vertebra segment is today, so they echo the segments. In the build, tie the ring's depth to the segment length (`TAIL.rows`) so a ring never straddles a break plane when the tail's scales shrink. Chevrons are the close second and look better on the straight part of the tail; choose them if direction matters more than reading at small sizes.

**For the build:**
- The regrown end gets the same rings as the original one. "The regrown end stays plain" (PLAN item 11) is about its skin, and the dead must still land there. If you would rather a regrown end fill at random, that is one condition.
- After the build, QA should measure touching pairs, taps at 390 and frame time.
- Expected cost at runtime: the tail order is worked out once per layout, and the back's cost function counts the same neighbours as today's.
- If your local copy is the one in `/home/user/shed`, note it is behind origin/main (651af03 against 44b4d71); these stills use main.
