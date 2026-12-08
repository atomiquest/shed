# Demo script, draft 1

A shot list for the video, recorded on the live site, https://shedgecko.app. It runs 2:50 including a 3-second end card, ten seconds under the 3-minute limit. Checked against `index.html` as of 8 Dec (design edits 78 to 87). The earlier drafts and their changelog are in this file's git history.

The beats follow the page:

| Time | Beat | What it shows |
|---|---|---|
| 0:00–0:17 | 1. Hook | The first screen; Play |
| 0:17–0:55 | 2. The gecko | The playback to its end, the closing sentence, "Share this gecko" and its card |
| 0:55–1:21 | 3. Launchpads | The launchpad geckos and rows; a tap turns the big gecko into one launchpad's |
| 1:21–2:01 | 4. You | The sample wallet; a token address checked live |
| 2:01–2:15 | 5. A finding | "What SHED found", liquidity at the 24-hour mark |
| 2:15–2:37 | 6. How we count | "Which launches" in one sentence; "Built with" names the endpoints |
| 2:37–2:47 | 7. Close | Back to the gecko and its credit; who it's for, what's next |
| 2:47–2:50 | End card | Address, repo, credit |

**How CoinGecko API and Solana are used, in one line.** CoinGecko API: launches from `/onchain/pools/megafilter`, liquidity and trading from `tokens/multi`, when each stopped from 4-hour OHLCV, warning signs from token info, a wallet's tokens from wallet PnL and trades; Solana, through Helius RPC: pool reserves now and at each launch's 24-hour mark, mint accounts, a wallet's token accounts and launch lists from creation transactions, with any Solana wallet connecting read-only.

**Figures.** Every figure is a named slot in square brackets, like [FOLLOWED_WEEK]. Fill them all from one snapshot, from the page as it stands in the takes, using the table under "Slots" at the end. Never type a figure into the edit and never speak one from memory or from this file. Words that contain a number but name a method, not a result ("24-hour mark", "four-hour candles", "30-day figures"), are quoted as the page writes them.

**Music.** atomiquest will cut the video to their own track. Each shot has a "Sync" note: the times here are a starting point; move each cut to the nearest beat or phrase change in the track and let the playback run to the music. The voice-over sits clear of the vocals: place it over instrumental passages or between sung lines, never over a sung line, and lower the music under the voice. No lyrics appear anywhere in the video, its captions or this script.

## Before you record

1. **Reduced motion off** in the system settings (macOS: System Settings, Accessibility, Display, Reduce motion), so the playback, the ants and the launchpad geckos move.
2. **A 1,440 window.** Chrome, a clean profile with only a Solana wallet extension, viewport 1,440 × 810 CSS px at 100% zoom, bookmarks bar off. Nothing else on screen: no dev tools, terminal, `.env`, Vercel, Helius or GitHub settings.
3. **One snapshot.** Load https://shedgecko.app/?gecko=classic (the classic giant day gecko in every take). Read the line under the timeline, "… CoinGecko data as of [AS_OF] …", and write the time down. Record every take inside that snapshot: check the time before each take, and never splice takes from two snapshots. Fill the slot table from the same snapshot before you record the voice.
4. **Zero console errors.** Before the first take, open dev tools, reload, check the Console shows no errors, then close dev tools. They never appear on camera.
5. **The opening frame.** The playback starts by itself: click **Pause**, drag the timeline thumb all the way left (the button reads **Play**, the back is bare, the tail empty), scroll to the very top. The period picker is on **Last week**.
6. **The credit in frame.** Check that "On-chain data powered by" with the GeckoTerminal lockup, under the scene, shows in the opening frame. If it sits below the fold, scroll down just enough to bring it in while keeping the sentence and the **Play** button in frame. It must not be cut out of frame in beat 2.
7. **The token for 4.3.** In the same snapshot, at the end of the playback, open a few cards (from "See which" by the shoulders, or a scale in the tail) and pick a token whose name is fine to broadcast and whose card shows it is a launch SHED follows. Take its address with **Copy address** and keep it ready to paste. Check it once a few minutes before the take, so the live check answers quickly. Never write the address into this file, the edit or a caption.
8. **Picture first, voice second.** Record the screen, read the slots off the recorded frames, then record the voice-over.

## Shot by shot

### Beat 1. Hook (0:00–0:17)

**Shot 1.1, 0:00–0:09.** Sync: open on a downbeat; hold the frame through the track's intro.
- On screen: the first screen, paused. The top bar ("What SHED found · Survival · How we count · Built with", "Code on GitHub", "Check a wallet or token"); the SHED wordmark; the headline "The long tail doesn't last long."; the lede; the numbers block ("Up to [time]", the period picker, the launches followed, the bar and its rows; under them "A sample: up to [PER_HOUR] launches an hour from each launchpad, never picked by how they did."); the strip under both with **Play** and the timeline at its left end (design edit 91); the gecko on the bark, its back bare; the credit under the scene.
- Click: none.
- Say:
  > The long tail doesn't last long. Every hour, new tokens hatch on Solana's launchpads, too many to watch them all.

**Shot 1.2, 0:09–0:17.** Sync: the click on **Play** lands on a beat.
- On screen: the first day plays slowly. New scales appear at the hips and climb the back; the bubble over the handle and "Up to …" in the numbers block move, and the rows count along; "Drag to rewind" sits by the handle
- Click: **Play** (at 0:09).
- Say:
  > SHED picks up to [PER_HOUR] an hour on each launchpad, never by how they did, and follows every one.

### Beat 2. The gecko (0:17–0:55)

**Shot 2.1, 0:17–0:25.** Sync: let the speed-up ("Speeding up to …") ride a build in the track.
- On screen: scales still trading turn red, each a mark on the back; some turn pale, lift off and fall into the tail. The running sentence on the left counts along ("[n] launches so far, [a] still trading, [b] about to stop."); read none of it.
- Click: none.
- Say:
  > Each scale is one launch. It climbs the back while its token trades, and falls into the tail when it stops.

**Shot 2.2, 0:25–0:33.** Sync: start the line as the first tail end breaks; time "ants" to the first carry.
- On screen: the end of the tail fills with pale scales and breaks off; it falls to the foot of the tree and a new end grows. When the ground holds its few ends, a line of ants walks in, lifts the oldest end and carries it off whole.
- Click: none.
- Say:
  > When the tail is full of the dead, the gecko drops it. Ants carry old ends off; the count keeps them.

**Shot 2.3, 0:33–0:43.** Sync: the closing sentence arrives with the playback's last beat; leave a bar of music before the voice.
- On screen: the clock stops. The closing sentence fades in on the left: "Last week: SHED followed [FOLLOWED_WEEK] launches. [DROPPED_WEEK] dropped off, [YOUNG_WEEK] too young to tell; [STILL_WEEK] still trading." The labels "still trading" by the shoulders and "dropped off" by the pile arrive with it. **Share this gecko** fades in at the scene's top left. The button reads **Replay**. Under the scene, the legend starting "SHED's labels:" and the credit.
- Click: none.
- Say:
  > [Read the closing sentence exactly as it stands.] Those are SHED's labels, from CoinGecko data and reads on Solana.
- Read only the clauses on screen: ", [YOUNG_WEEK] too young to tell" only when it is there, ", [n] with warning signs" when it is there, and "trading now" in place of "still trading" if the page says so.

**Shot 2.4, 0:43–0:55.** Sync: open the card on a beat; hold it for a full bar.
- On screen: the gecko card: "Solana's long tail", the sample line, the closing sentence, the 24-hour line when it fits, the earlier week's three counts, "SHED's labels as of …" with the data's time, and "On-chain data powered by" with the GeckoTerminal lockup. Then the button reads "Image copied" and the line under the card says "Image copied. Open X and paste it into your post (Ctrl+V or ⌘V)."
- Clicks: **Share this gecko**; **Copy image**; hold two seconds; **×** in the card's corner.
- Say:
  > The week fits on one card, credit and all, ready to share.

### Beat 3. Launchpads (0:55–1:21)

**Shot 3.1, 0:55–1:10.** Sync: the small geckos run in on a phrase start.
- On screen: the top bar's **Survival** jumps to "Survival by launchpad", tab **Since [WINDOW_DAY]** pressed. The caption "Since [WINDOW_DAY], each launchpad as its own gecko. Tap one to watch it shed." The small geckos run in and settle, each in its launchpad's colours, with its name and "[n] followed since [WINDOW_DAY], [k] still trading" under it. Below, the rows: each name, a small curve, the share in the column the header names ("After [ROW_SPAN]"), and under it "k of n" and "likely …". Under the rows: [ROWS_LINE]. The text credit "Source: GeckoTerminal".
- Click: **Survival** (top bar). Then scroll a little, if needed, to bring the Pump.fun row and the line under the rows into frame.
- Say:
  > Each launchpad gets a gecko of its own, and a row: the share still trading [ROW_SPAN] after launch, with its likely range. On Pump.fun, [PF_K] of [PF_N]. [ROWS_LINE]
- [PF_K] of [PF_N] is the Pump.fun row's count as printed; if it prints a range ("k1–k2 of n"), read "[PF_K_LOW] to [PF_K] of [PF_N]". Read [ROWS_LINE] only if the line shows; otherwise end on the count. Compare no launchpads aloud beyond that line.

**Shot 3.2, 1:10–1:21.** Sync: the tap on a beat; the scroll up rides the next bar.
- On screen: the page scrolls up to the scene, which turns into Pump.fun's own gecko, in its colours, drawn from its launches alone. The sentence on the left now counts Pump.fun's launches; the line under the scene reads "Pump.fun's gecko. Back to every launch".
- Clicks: Pump.fun's small gecko; hold three seconds; then **Back to every launch** under the scene (so later beats come back to every launch, not Pump.fun's).
- Say:
  > Tap one, and the big gecko becomes that launchpad's, drawn from its launches alone.
- Its colours are taken from the launchpad's own look and mean nothing more. Never suggest a launchpad made, sponsors or endorses SHED.

### Beat 4. You (1:21–2:01)

**Shot 4.1, 1:21–1:33.** Sync: a change of section in the track.
- On screen: the wallet block under the strip, "Is your token still on the gecko?": the address field, **Check**, **Connect wallet**, "or try a sample wallet · a token", "Read-only. SHED never asks you to sign." The pointer rests on **Connect wallet** for a moment, then clicks **a sample wallet**. The status line reads "Showing a sample wallet with [made-up count] made-up launchpad tokens. Sample gecko: [name]." The gecko becomes the sample wallet's, in its own pattern, and its playback runs.
- Click: **a sample wallet**.
- Say:
  > Now a wallet. Connect one, or paste an address: SHED only reads it and never asks you to sign. This is SHED's sample wallet, made up, and labelled so.
- The sample's counts are made up: never read them aloud. Its cards carry "Sample data, not real figures" and no GeckoTerminal credit; don't open them.

**Shot 4.2, 1:33–1:42.** Sync: let the drag run across one bar.
- On screen: the thumb is dragged to the right end; the sample's scales settle and its end sentence ("Sample wallet: …") shows.
- Click: drag the timeline thumb all the way right.
- Say:
  > Its launchpad tokens become the scales of its own gecko, judged by the same rule.

**Shot 4.3, 1:42–2:01.** Sync: **Check** on a beat; the card opens on the next.
- On screen: paste the token address picked before recording into the field (heading now "Check another wallet or token") and click **Check**. The status reads "Growing a new tail… A token takes a few seconds; …". The page returns to SHED's launches at the end of the playback, the classic gecko again, and the token's card opens, judged live: its pose, "Launched on [launchpad], [date]", its state, "Checked live just now." (or "… minutes ago"), a line on the launches SHED followed on the same launchpad, and "On-chain data powered by" with the lockup. Hold, then close it: a ring with its ticker closes in on its scale on the gecko.
- Clicks: the address field, paste, **Check**; hold three seconds; **×**.
- Say:
  > Or paste a token address. SHED reads it on Solana, checks it live with CoinGecko, and opens its card: what happened to it, never what to do.
- If the page stays on the sample wallet after **Check**, click **Back to SHED's launches** first and do the take again. Say "a token address"; never read the address aloud and never show it in a caption.

### Beat 5. A finding (2:01–2:15)

**Shot 5.1, 2:01–2:15.** Sync: the jump on a beat; the counts in a quiet bar.
- On screen: the top bar's **What SHED found** jumps to the section. Frame the heading, the four findings and the credit under them, "Source: GeckoTerminal". The 24-hour finding leads: "[DAY_KEPT] launches kept trading for a day. [DAY_HELD] still held [BAR] in their pools at the 24-hour mark." with its note "Of [DAY_JUDGED] launches judged, picked at random times; pools read on Solana by SHED."
- Click: **What SHED found** (top bar).
- Say:
  > What SHED found. Of [DAY_JUDGED] launches picked at random times, [DAY_KEPT] kept trading for a day. Read on Solana, [DAY_HELD] still held [BAR] in their pools at the 24-hour mark.
- Read the counts exactly as the finding gives them; claim no share or ratio the page doesn't print. Don't say "died" or "rugged": the finding says only what the pools held. If the finding isn't shown in that snapshot, use the looser-rule finding instead, read in its own words.

### Beat 6. How we count (2:15–2:37)

**Shot 6.1, 2:15–2:27.** Sync: open the fold on a beat.
- On screen: the top bar's **How we count** jumps to the section; the fold **Which launches** opens. Frame its sentence "Older launches are left out: CoinGecko's listings start dropping dead pools after [DROP_AGE], so an older sample would flatter survival." and `/onchain/pools/megafilter` in code type.
- Clicks: **How we count** (top bar); **Which launches**.
- Say:
  > Why it's fair: CoinGecko's listings start dropping dead pools after [DROP_AGE], so an older sample would flatter survival. SHED follows each launch from its first days.
- Say "listings", never "CoinGecko forgets": the dead-pool test was of the launch listings.

**Shot 6.2, 2:27–2:37.** Sync: a slow scroll across one phrase.
- On screen: scroll on to "Built with": the CoinGecko API block (launches from `/onchain/pools/megafilter`, `tokens/multi`, 4-hour OHLCV, token info, wallet PnL and trades, "Data powered by CoinGecko API"), the Solana block ("Read through Helius RPC: …"), and the line "Built for the Long Tail hackathon on Solana. SHED is independent, not made or endorsed by CoinGecko."
- Click: scroll only.
- Say:
  > Launches come from CoinGecko's megafilter, trading from tokens multi and four-hour candles. Pools, wallets and launch lists are read on Solana, through Helius.

### Beat 7. Close (2:37–2:47)

**Shot 7.1, 2:37–2:47.** Sync: land the last line before the track's final chord.
- On screen: the SHED icon at the top bar's left brings the page back to the top: the classic gecko at the end of its playback, the closing sentence, **Share this gecko**, and under the scene the legend and "On-chain data powered by" with the GeckoTerminal lockup, in frame.
- Click: the SHED icon in the top bar.
- Say:
  > SHED is for anyone looking at a new launch, a survivor, or a wallet. Next, from [MONTH_DAY]: 30-day figures. On-chain data powered by GeckoTerminal.

### End card (2:47–2:50)

- Made in the edit: bark-brown ground, the SHED wordmark, and:
  - shedgecko.app
  - github.com/atomiquest/shed
  - "On-chain data powered by" with `assets/GT-Lockup-1.svg`, unmodified
  - "Data powered by CoinGecko API"
  - "SHED is independent, not made or endorsed by CoinGecko."
- No voice, no figures, no other logos. Sync: hold on the track's last note.

## Voice-over only (for reading)

Square brackets: read from the page in that snapshot.

> The long tail doesn't last long. Every hour, new tokens hatch on Solana's launchpads, too many to watch them all.
>
> SHED picks up to [PER_HOUR] an hour on each launchpad, never by how they did, and follows every one.
>
> Each scale is one launch. It climbs the back while its token trades, and falls into the tail when it stops.
>
> When the tail is full of the dead, the gecko drops it. Ants carry old ends off; the count keeps them.
>
> Last week: SHED followed [FOLLOWED_WEEK] launches. [DROPPED_WEEK] dropped off, [YOUNG_WEEK] too young to tell; [STILL_WEEK] still trading. Those are SHED's labels, from CoinGecko data and reads on Solana.
>
> The week fits on one card, credit and all, ready to share.
>
> Each launchpad gets a gecko of its own, and a row: the share still trading [ROW_SPAN] after launch, with its likely range. On Pump.fun, [PF_K] of [PF_N]. [ROWS_LINE]
>
> Tap one, and the big gecko becomes that launchpad's, drawn from its launches alone.
>
> Now a wallet. Connect one, or paste an address: SHED only reads it and never asks you to sign. This is SHED's sample wallet, made up, and labelled so.
>
> Its launchpad tokens become the scales of its own gecko, judged by the same rule.
>
> Or paste a token address. SHED reads it on Solana, checks it live with CoinGecko, and opens its card: what happened to it, never what to do.
>
> What SHED found. Of [DAY_JUDGED] launches picked at random times, [DAY_KEPT] kept trading for a day. Read on Solana, [DAY_HELD] still held [BAR] in their pools at the 24-hour mark.
>
> Why it's fair: CoinGecko's listings start dropping dead pools after [DROP_AGE], so an older sample would flatter survival. SHED follows each launch from its first days.
>
> Launches come from CoinGecko's megafilter, trading from tokens multi and four-hour candles. Pools, wallets and launch lists are read on Solana, through Helius.
>
> SHED is for anyone looking at a new launch, a survivor, or a wallet. Next, from [MONTH_DAY]: 30-day figures. On-chain data powered by GeckoTerminal.

About 340 words, read calmly. If a take runs past 2:55, cut in this order: "Those are SHED's labels, from CoinGecko data and reads on Solana." down to "Those are SHED's labels." (2.3); "and follows every one" (1.2); the sentence on Pump.fun (3.1); "what happened to it, never what to do" (4.3).

## If something goes wrong

- **The playback stutters:** close other tabs and apps and record again. If it still stutters, drag the timeline thumb slowly from left to right over beat 2 instead of pressing **Play**; the words stay the same.
- **The token check is slow:** check the token again a few minutes before the take; if it still lags, cut from the status line to the card with a plain jump cut.
- **Reduced motion is on by mistake:** the page opens on the end state and the ants never come. Turn it off and reload.

## Slots

Read every slot from the page in the snapshot whose time you wrote down ("Before you record", 3), on the frames of the take. The snapshot fields are named so the data-analyst can confirm each figure against `data/snapshot.json` before the voice is recorded.

| Slot | Where to read it on the page | Snapshot field or computation |
|---|---|---|
| [AS_OF] | The line under the timeline, "CoinGecko data as of …" (not spoken) | `generated_at` |
| [PER_HOUR] | The line under the timeline, "SHED picks up to … an hour on each launchpad" | `fair_set.per_launchpad_per_hour` |
| [FOLLOWED_WEEK] | The closing sentence, "Last week: SHED followed … launches." | Counted by the page (`statText`) from the snapshot's tokens launched in the last week |
| [DROPPED_WEEK] | The closing sentence, "… dropped off" | Same; launches in the week that dropped off by SHED's rule |
| [YOUNG_WEEK] | The closing sentence, "… too young to tell" (only when shown) | Same; launches under a day old not at the bar yet |
| [STILL_WEEK] | The closing sentence, "… still trading" (or "trading now") | Same; tokens still trading by SHED's rule |
| [WINDOW_DAY] | The first tab of "Survival by launchpad", "Since …", and the caption above the small geckos | `window_start`, as the page's T00 (data-analyst to confirm) |
| [ROW_SPAN] | The rows' column header, "After a day" or "After a week": read "a day" or "a week" | The page's switch to week-one figures (when it comes: How we count, "Survival by launchpad") |
| [PF_K], [PF_N] (and [PF_K_LOW] if the row prints a range) | The Pump.fun row, the "k of n" under its share | `rule_check.day_mark.rt.by_launchpad["pump-fun"]` for day one (`lasted`, `judged`; the low end `lasted_if_unknown_failed`), else counted by the page from the snapshot's tokens |
| [ROWS_LINE] | The line under the rows, read word for word only if it shows | Computed by the page (Holm-corrected pairwise test) |
| [DAY_KEPT] | The 24-hour finding, its first count, "… launches kept trading for a day." | Counted by the page (`dayMark().N`) from the snapshot's tokens picked at a random time |
| [DAY_HELD] | The 24-hour finding, its second count, "… still held … in their pools at the 24-hour mark." | `rule_check.day_mark.rt.all.passed` |
| [DAY_JUDGED] | The 24-hour finding's note, "Of … launches judged, picked at random times" | `rule_check.day_mark.rt.all.judged` |
| [BAR] | The 24-hour finding's sentence, "still held … in their pools" | `rules.alive_reserve_usd`, as the page prints it |
| [DROP_AGE] | How we count, "Which launches": the words after "start dropping dead pools" | Page wording from the dead-pool test (`data/deadpool-test.json`); not in the snapshot |
| [MONTH_DAY] | How we count, "Survival by launchpad": "30-day figures for these launches start on …" | `month_from` |

Names on screen that are not figures (the sample gecko's name, the token's name and ticker, the launchpad on its card) are read off the screen if said at all; this script doesn't say them.

## Open questions for you

These are my picks while you were away; change any of them.

1. **The sample wallet, not yours.** Beat 4 uses **a sample wallet**, as the brief asked, and shows **Connect wallet** without clicking it, so no address appears anywhere. The cost: the wallet's own Solana read (token accounts, the SOL in them) isn't on camera; the token check in 4.3 carries the live Solana read instead. If you'd rather connect your own wallet, 4.1 and 4.2 change, and the status line then shows a short address.
2. **The finding is liquidity at the 24-hour mark.** It leads "What SHED found", it is SHED's own reading on Solana, and it is the one people would share. The fallback, if it hides that day, is the looser-rule finding.
3. **Pump.fun for the launchpad tap.** It is the one most viewers know. The script reads only its own count and the page's line under the rows, and ranks nothing.
4. **No opening card.** The video opens on the live page, whose first line is already the tagline, so every frame but the 3-second end card is the working site.
5. **No figure in the hook.** The brief's "thousands a day, almost all die within hours" has no figure on the page to stand on, so the hook says what is on screen (the tagline, the hourly sample) and the closing sentence brings the first real counts at 0:33.
6. **The gecko card, not the wallet card, is the share moment.** It comes right as **Share this gecko** appears (2.4); the sample wallet's card says "Sample data, not real figures" and carries no credit, so it stays closed.
7. **Order.** The brief's order puts the finding and How we count after the wallet; the script keeps it, so the proof closes the video before the credits.
8. **Music.** Shot times are a starting point for your track; the cut order under "Voice-over only" keeps the voice inside 2:50 if the track's phrasing stretches a beat.
