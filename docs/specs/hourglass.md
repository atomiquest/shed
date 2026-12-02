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

What the real data looks like (snapshot of 1 Dec, 2,345 sampled launches): of the tokens that dropped off, 17% did so within 1 hour, 76% within 6 hours, 82% within a day and 91% within a week; 80 were still trading. So most scales fall from the lowest bands, and the few above "1 week" stand out.

## Rules for the data-analyst to set (proposals; confirm or replace, then record here)

1. **Loosening.** Proposal: from the moment a token's 4-hour volume falls below 10% of its own peak for good, until it drops off. Needs a new per-token field from the script (for example `S`, in the same day units as `L` and `D`). Check it gives most dying tokens a visible pale phase without making living tokens look dead.
2. **Height scale.** Log of age in hours; check the band positions leave room for the survivors to be told apart.
3. **Tail size.** A fixed number of dead tokens per tail, stated on the page ("each tail holds 400 dead tokens"), tuned so a full playback has roughly 5 to 8 drops. The number of tails is arithmetic, never presented as a finding.
4. **Wallet tail size.** Proposal: a third of the wallet's launchpad tokens, at least 5, so a mostly-dead wallet drops its tail.

## Must hold

- Every scale is a real token; counts on the page match the scene.
- 60fps at 1440px with every token; works at 390px; reduced motion shows the end state with the bands, survivors and pile.
- Zero console errors; qa-tester before each push; judge review when done.
- Colours stay in the palette object; the species is still open.
