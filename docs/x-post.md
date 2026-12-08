# X thread, draft 1

A draft for atomiquest to post, or change, around 12 Dec. Not posted. Four posts, plus one optional post. Checked against the page as of 8 Dec. The earlier draft is in this file's git history.

**How to use it**

- **Figures are named slots**, like [FOLLOWED_WEEK]. On the day, fill them all from https://shedgecko.app in one snapshot: write down the time in the line under the timeline ("CoinGecko data as of …") and read every slot within that snapshot, using the table at the end. Never post a figure from this file or from memory. If a slot's source isn't on the page that day, its post waits.
- **Length.** Each post is at most 280 characters as X counts them: a link counts as 23, a line break as 1. Each count below is at the widest slot widths in the table. If a figure is wider still, recount before posting.
- **The picture.** Attach the gecko card to post 1: on the page, let the playback end, click **Share this gecko**, then **Copy image**, and paste it into the post. The card carries "On-chain data powered by" with the GeckoTerminal lockup, so the credit travels with the picture. Alt text, filled from the same snapshot: "SHED's gecko card: a gecko clinging to a tree, red marks on its back for tokens still trading, shed tail ends at its foot. Last week: SHED followed [FOLLOWED_WEEK] launches. [DROPPED_WEEK] dropped off; [STILL_WEEK] still trading. SHED's labels; on-chain data powered by GeckoTerminal."
- **Rules.** No other hackathon entry is named or tagged. Nothing says to buy, sell or hold. No wallet or token address. @coingecko_api and @superteam are tagged in a credit and a thanks only, with nothing that suggests a partnership or an endorsement. Figures that use SHED's labels say so.

## Post 1: the gecko (277 characters at the widest slots; attach the gecko card)

> The long tail doesn't last long.
>
> SHED draws Solana launches as a gecko on a tree. Each scale is one launch: it climbs the back while its token trades and falls into the tail when it stops.
>
> Last week: [STILL_WEEK] of the [FOLLOWED_WEEK] launches SHED followed are still trading (SHED's label).

The tagline and the lede, close to the page's words, then the closing sentence's two counts. If the closing sentence says "trading now" instead of "still trading" that day, write "are trading now" (shorter, so the count holds).

## Post 2: why follow from birth (276 characters)

> Why follow launches from their first days? CoinGecko's listings start dropping dead pools after [DROP_AGE], so a sample of older launches would flatter survival.
>
> SHED picks up to [PER_HOUR] launches an hour on each launchpad, never by how they did, and follows each one from there.

Both halves are the page's own: How we count, "Which launches", and the line under the timeline. Say "listings", never "CoinGecko forgets": the dead-pool test was of the launch listings.

## Post 3: what trading alone misses (251 characters)

> Of [DAY_JUDGED] launches SHED picked at random times, [DAY_KEPT] kept trading for a day ([VOL_BAR] traded in 24 hours).
>
> Read on Solana at the 24-hour mark, [DAY_HELD] of those still held [BAR] in their pools.
>
> Trading says [DAY_KEPT]. The pools say [DAY_HELD].
>
> Labels are SHED's.

The 24-hour finding in "What SHED found", leading that section. [DAY_HELD] counts the launches whose pools passed; those whose pools couldn't be read are not in it, so never write "[DAY_HELD] lasted a day". If the finding isn't shown that day, leave this post out.

## Optional, between posts 3 and 4: the launchpads (257 characters)

Use it only if the line under the rows of "Survival by launchpad" reads exactly "No launchpad clearly beats another: their ranges overlap." that day.

> Each launchpad gets a gecko of its own. Tap one on the page and the big gecko becomes that launchpad's, drawn from its launches alone.
>
> Still trading (SHED's label) [ROW_SPAN] after launch, since [WINDOW_DAY]: no launchpad clearly beats another. Their ranges overlap.

## Post 4: you, the link and the credits (269 characters)

> Connect a Solana wallet, or paste a token address. SHED reads it on Solana, checks it live with CoinGecko data and draws a gecko or a card. It never asks you to sign.
>
> https://shedgecko.app
>
> Data: @coingecko_api. Built for the Long Tail hackathon; thanks, @superteam.

## Slots

Every slot from https://shedgecko.app in one snapshot, read on the day. The widths are the widest the counts above allow for; the data-analyst can confirm each figure against the named field in `data/snapshot.json`.

| Slot | Post | Where to read it on the page | Snapshot field or computation | Widest counted |
|---|---|---|---|---|
| [STILL_WEEK] | 1 | The closing sentence at the end of the playback, "… still trading" | Counted by the page from the snapshot's tokens launched in the last week | 4 characters ("1,234") |
| [FOLLOWED_WEEK] | 1 | The closing sentence, "Last week: SHED followed … launches." | Same | 6 ("12,345") |
| [DROPPED_WEEK] | alt text | The closing sentence, "… dropped off" | Same | (alt text: up to 1,000 characters) |
| [DROP_AGE] | 2 | How we count, "Which launches": the words after "start dropping dead pools" | Page wording from the dead-pool test (`data/deadpool-test.json`); not in the snapshot | 12 |
| [PER_HOUR] | 2 | The line under the timeline, "SHED picks up to … an hour on each launchpad" | `fair_set.per_launchpad_per_hour` | 2 |
| [DAY_JUDGED] | 3 | The 24-hour finding's note, "Of … launches judged, picked at random times" | `rule_check.day_mark.rt.all.judged` | 6 ("12,345") |
| [DAY_KEPT] | 3 | The 24-hour finding, "… launches kept trading for a day." | Counted by the page (`dayMark().N`) from the snapshot's tokens picked at a random time | 5 ("1,234"), twice |
| [DAY_HELD] | 3 | The 24-hour finding, "… still held … in their pools at the 24-hour mark." | `rule_check.day_mark.rt.all.passed` | 4 ("1,234"), twice |
| [BAR] | 3 | The 24-hour finding, "still held … in their pools" | `rules.alive_reserve_usd`, as the page prints it | 6 |
| [VOL_BAR] | 3 | How we count, "Still trading": "at least … of the token traded" | `rules.volume_24h_usd`, as the page prints it | 6 |
| [ROW_SPAN] | optional | The rows' column header, "After a day" or "After a week": write "a day" or "a week" | The page's switch to week-one figures | 6 |
| [WINDOW_DAY] | optional | The first tab of "Survival by launchpad", "Since …" | `window_start`, as the page's T00 (data-analyst to confirm) | 6 |

## Open questions for you

These are my picks while you were away; change any of them.

1. **The link goes in post 4, not post 1.** Post 1 keeps its room for the picture's caption and the closing count. If you'd rather have the link on the first post, swap its last paragraph for the link: post 1 is then 214 characters, and post 4 keeps the link too.
2. **Both tags in the last post only**, as a credit ("Data: @coingecko_api") and a thanks ("thanks, @superteam"). No tag in posts 1 to 3.
3. **Four posts, with the launchpad post optional.** It adds the launchpad geckos but depends on the line under the rows; the thread reads the same without it.
4. **Post 3 is the 24-hour finding,** the same one the video reads: SHED's own reading on Solana, the finding most likely to be shared. Its last line, "Trading says … The pools say …", is the contrast in the page's own counts, with no ratio the page doesn't print.
5. **No figure from outside the page.** The old optional post with the 2 Dec dead-pool sample counts is gone: those figures aren't on the page or in the snapshot.
6. **When to post.** Around 12 Dec, soon after a data refresh, so the counts and the card come from the snapshot the page shows when people click through.
