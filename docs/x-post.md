# X thread, draft (storyteller, 7 Dec; judge fix 2)

**A draft for atomiquest to post or change. Not posted.** It leads with SHED's two original facts: the launch lists forget the dead, and trading alone counts more launches as lasting a day than their pools do.

How to use it:

- **Figures in square brackets are read on submission day,** from "What SHED found" on https://shedgecko.app, in one snapshot (check the "as of" time under the timeline):
  - **[J]:** the launches judged, in the note under the 24-hour finding.
  - **[N]:** the first count in that finding's sentence, "Of the [N] launches SHED followed that kept trading for a day".
  - **[M]:** the second count, "[M] still held $5,000 in their pools at the 24-hour mark".

  Never post figures from this file or from memory. If the 24-hour finding isn't on the page that day, post 2 waits.
- **Length.** Each post is at most 280 characters as X counts them: a link counts as 23. Counted here with room for the widest slots: [J] up to 6 characters ("12,345"), [N] up to 5, [M] up to 4. Post 2 reaches exactly 280 at those widths; if a figure is wider still, cut "traded " from it.
- **The picture.** Attach the gecko card ("Share this gecko" at the end of the playback, then "Copy image") to post 3. It carries "On-chain data powered by" with the GeckoTerminal lockup, so the attribution travels with it.
- **Rules.** No other hackathon entry is named or tagged. Nothing says to buy, sell or hold. Only @coingecko_api is tagged, in the credit line, with no suggestion of a partnership.

## Post 1 (fact a), 247 characters

> CoinGecko's lists of new Solana launches forget the dead. After about a week, a launch that stopped trading can't be found in them, so survival counted from those lists looks better than it is.
>
> SHED follows launches from their first days instead.

Source: the dead-pool test (`data/deadpool-test.json`, 2 Dec), `docs/METHOD.md`, "Following launches from birth", and the page's "Which launches" fold ("CoinGecko's listings start dropping dead pools after about a week").

## Post 2 (fact b), about 266 characters with today's widths, 280 with the widest slots

> Of [J, read on submission day] launches SHED picked at random and followed past their first day, [N, read on submission day] kept trading for a day by volume alone ($5,000 traded in 24 hours).
>
> Read on Solana at the 24-hour mark, [M, read on submission day] of those [N] still held $5,000 in their pools.
>
> Volume says [N]. The pools say [M].

"Picked at random" because [J] counts only the launches picked at a random time in their hour, as the finding's note says, not every launch SHED follows.

Source: the 24-hour finding (`#f5` in `index.html`). [N] is `dayMark().N`. [M] is `rule_check.day_mark.rt.all.passed` in `data/snapshot.json`. [J] is `rule_check.day_mark.rt.all.judged`. [M] counts only launches whose pools passed. Launches whose pools couldn't be checked are not in it, so don't write "[M] lasted a day": the snapshot's `lasted` count includes them and can be higher.

## Post 3 (the gecko), about 230 characters; attach the gecko card

> SHED draws these launches as a gecko on a tree. Each scale is one launch: it climbs the back while the token trades and falls into the tail when it stops. When the end of the tail is full, the gecko sheds it and grows a new one.

## Post 4 (you, the link and the credit), 257 characters

> Connect a Solana wallet, or paste any address, and its launchpad tokens become the scales, judged by the same rule. SHED only reads it.
>
> "Still trading" is SHED's label, from CoinGecko data and reads on Solana.
>
> https://shedgecko.app
>
> Data: @coingecko_api

## Optional, between posts 1 and 2: how big the flattering is

**Use only if the data-analyst confirms these figures first.** They are not on the page or in today's snapshot. They are a dated set in `docs/METHOD.md`, "Following launches from birth", from the 2 Dec 14:36 UTC snapshot, under the rule of that day, before liquidity was read on Solana. If they are not confirmed, leave this post out. The thread reads the same without it.

> How much better? In a 2 Dec sample drawn from those lists, 1 of 477 launches 1 to 6 days old was still trading a day after launch. Of launches 14 to 60 days old, 419 of 1,682 were (25%). The dead had already left the list.

About 220 characters.
