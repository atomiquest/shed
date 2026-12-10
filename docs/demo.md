# Demo video

## The posted cut: 1:07, on X

The demo video is atomiquest's post on X (the link is in the README): 1:07, 1,920 × 1,080, 30 fps, cut to atomiquest's own edit of the SHED theme. OG SHED rendered it from the repo at the 8 Dec, 22:33 UTC snapshot, with the page's own clock stepped frame by frame and the scene's own zoom for close-ups; the live token check is footage from the same snapshot. Captions sit on a pale, partly see-through pill, their figures read from the page in the same run. Its figures are that snapshot's, so the live page, refreshed during the day, shows different counts.

Shots, in order (times where the edit fixes them):

1. The gecko's eye.
2. Play, on the beat.
3. Scales climbing the back and falling into the tail.
4. The 24-hour finding.
5. Five tail ends breaking off (0:26).
6. The live token check.
7. Five token cards in five poses (0:33.5).
8. The ants carrying an end away (0:36.5).
9. The share card.
10. Four skins (0:47).
11. Survival by launchpad and Pump.fun's gecko (0:52).
12. The end card.

The track is atomiquest's and the 1:07 cut's render scripts stay with OG SHED, so neither is in the repo.

## An earlier render: 176 s, not posted

Before the 1:07 cut, `scripts/demo-video.mjs` rendered a longer version from the live page: no audio, 1920 × 1080, 30 fps, 176.0 s, captions from `scripts/demo-captions.json` (one line each, times in seconds from the first frame, figures as slots the renderer fills from the page in the same run). It is kept here as a record and was not posted. Its shot list (`shot-list.md`) was handed over with the video and is not in the repo; the table below has the same shots. Earlier drafts, with a voice-over, are in this file's git history.

### Shots

Times are seconds from the first frame. The renderer loads the page with `?gecko=classic`, so every shot shows the classic giant day gecko.

| # | Start | On screen | Captions |
|---|---|---|---|
| 1 | 0.00 | The first screen, paused, the timeline at its left end: the headline "The long tail doesn't last long.", the lede, the numbers block with the period picker on **Last week**, **Play**, the gecko with a bare back, and "On-chain data powered by" with the GeckoTerminal lockup under the scene | c1 |
| 2 | 7.59 | Click **Play**. The first day plays slowly: new scales appear at the hips and start to climb; the numbers count along | c2, c3 |
| 3 | 23.29 | The playback speeds up. Scales still trading turn red and climb the back; some turn pale, lift off and fall into the tail | c4, c5, c6 |
| 4 | 46.88 | A tail end full of pale scales breaks off and drops to the foot of the tree; a new end grows. Later a line of ants carries an old end away | c7 |
| 5 | 62.58 | The clock stops: the numbers block's end counts, "Still trading" by the back, **Share this gecko** fading in. At 70.24 a zoom onto the red marks on the back. At 75.47 click **Share this gecko**: the gecko card, with "On-chain data powered by" and the lockup | c8, c9, c10 |
| 6 | 85.96 | Cut to **What SHED found**: the 24-hour finding leads, its scales and its note | c11 |
| 7 | 96.46 | Cut to **Survival by launchpad**: the five launchpad geckos with their October counts. At 104.33 click Pump.fun's gecko: the page scrolls up and the big gecko becomes Pump.fun's | c12, c13 |
| 8 | 114.82 | Cut to the wallet block, "Is your token still on the gecko?" | c14 |
| 9 | 117.45 | **Connect wallet** shown, not clicked; click **a sample wallet**: the gecko becomes the sample wallet's, labelled as sample | c15 |
| 10 | 133.10 | Cut back to the wallet block; a token address pasted into the field; at 135.67 click **Check**: the token's card, "Checked live just now.", with the lockup | c16 |
| 11 | 151.42 | Cut to **Built with**: the CoinGecko API list with "Data powered by CoinGecko API", the Solana list, "SHED is independent, not made or endorsed by CoinGecko." | c17 |
| 12 | 164.21 | Back to SHED's launches at the top: the gecko at the end of its playback (the checked token's scale ringed), the pointer on its credit | c18 |
| 13 | 169.48 | End card: shedgecko.app, github.com/atomiquest/shed, both credits, "An independent hackathon entry" | endcard |

Rules for the render: the sample wallet's counts are made up and never captioned; its cards stay closed. The token in shot 10 is one SHED follows, picked in the same run; its address never appears in a caption. No other logos.

### Slots

The renderer reads every slot from the page in the same run, so all figures come from one snapshot. The data-analyst can confirm each against `data/snapshot.json`.

| Slot | Caption | Where it is read on the page | Snapshot field or computation |
|---|---|---|---|
| [PER_HOUR] | c3 | The line under the numbers block (`#src1`), "A sample: up to … launches an hour from each launchpad, never picked by how they did." | `fair_set.per_launchpad_per_hour` |
| [PERIOD] | c8 | The period shown, in the closing sentence's words (`PERD.lead`: "Last day", "Last week", "Last 2 weeks"); the picker's button for two weeks reads "2 weeks", so use the lead, not the button | The period picked; the page offers it only when the window covers it |
| [FOLLOWED] | c8 | The numbers block's big figure (`#nn`), "… launches followed", at the end of the playback | Counted by the page (`countAt`) from the snapshot's tokens launched in the period |
| [STILL] | c8 | The numbers block's "Still trading" row (`#nr-r b`), as printed: a range ("12–15") where some trade with liquidity unknown | Same |
| [DROPPED] | none now | The numbers block's "Dropped off" row (`#nr-d b`) | Same |
| [DAY_KEPT] | c11 | The 24-hour finding (`#f5f`): the second count in "… of …" | Counted by the page (`dayMark().N`): tokens with `rt` 1, at least a day old at `generated_at`, whose drop-off by trading alone (`Dt`, else `D`) is null or more than a day after launch |
| [DAY_HELD] | c11 | The 24-hour finding (`#f5f`): the first count in "… of …" | `rule_check.day_mark.rt.all.passed` (data-analyst, 8 Dec: confirmed; each of these launches is also in [DAY_KEPT]. Launches that couldn't be checked or wait to be read are in [DAY_KEPT], not in [DAY_HELD]: it counts only those read as holding, and the page's note says how many weren't read) |

If the 24-hour finding is hidden in the run, or has no "k of n", the renderer stops rather than fill c11 from anywhere else. c9 holds only while no token trades with liquidity unknown: if [STILL] is a range (a red ring on the back), c9 reads "Each red mark is one token trading (SHED's label); a ring means its liquidity is unknown."
