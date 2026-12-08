# October's contrast: should it become a finding? (data-analyst, 8 Dec)

Judge review #4, pick 5. On the "October, a month later" tab, Raydium LaunchLab's other apps sit well above Pump.fun a day later. Their ranges don't overlap, while the only overlap line on the page belonged to the first tab. Since 8 Dec the October tab has its own computed line (see "What the page says now"). This note asks whether the contrast should also be promoted to a finding.

**Recommendation: no.** The contrast is real for that one week. It holds up within the sample, but it is judged by trading alone and it doesn't show up again in December's launches. So it stays a computed line on the October tab, with its caveat. It doesn't become a finding.

## The data

`data/sample-30day-summary.json` (judged 2 Dec 17:42 UTC), copied from `data/sample-30day.json`. Launches made from 25 to 31 Oct, listed from their creation transactions on Solana and judged with CoinGecko's 4-hour candles under rule B. Every figure below was recomputed from those files with the page's own Fisher and Holm code (`fisher`, `holm` in `index.html`).

How each launchpad was sampled (the `listing` block in `data/sample-30day.json`):

| Launchpad | Listed that week | Sampled | How |
|---|---|---|---|
| Pump.fun | 309,214 signatures (about 308,000 creations) | 1,000 | simple random sample of every signature |
| Raydium LaunchLab, other apps | 4,835 (all 1,008 ten-minute windows read) | 1,000 | simple random sample of a full list |
| Meteora DBC | about 19,000 | 1,000 | 56 of 1,008 ten-minute windows, so a cluster sample |
| StonkFun | 8,392 (all windows read) | 1,000 | simple random sample of a full list |
| Bonk.fun | 444 (all windows read) | 444 | every launch |

Bonk.fun and StonkFun failed the calibration against launches followed from birth: none were followed in the calibration hours. The page marks them "read with care".

## Counts

"Lasted" means still trading n days after launch, by trading alone. Each count is given twice, matching the two ways the page counts launches CoinGecko couldn't find: left out (the higher share) and counted as dropped off (the lower share). The range runs from the lower share's Wilson 95% low end to the higher share's high end.

| Launchpad | A day later | A week later | A month later |
|---|---|---|---|
| Pump.fun | 7 of 1,000 (0.3–1.5%) | 2 of 1,000 (under 0.8%) | 1 of 1,000 (under 0.6%) |
| Raydium LaunchLab, other apps | 46 of 862 found; 46 of 999 (3.4–7.1%) | 17 of 862; 17 of 999 (1.0–3.2%) | 2 of 862; 2 of 999 (under 0.9%) |
| Meteora DBC | 10 of 908; 10 of 943 (0.5–2.1%) | 1 of 908; 1 of 943 (under 0.7%) | 0 of 908; 0 of 943 (under 0.5%) |
| Bonk.fun | 1 of 439; 1 of 444 (under 1.3%) | same | same |
| StonkFun | 19 of 805; 19 of 1,000 (1.2–3.7%) | 3 of 805; 3 of 1,000 (0.1–1.1%) | 1 of 805; 1 of 1,000 (under 0.7%) |

## The test

This is the first tab's test. For each column it runs a two-sided Fisher's exact test on all 10 pairs and applies Holm's correction across those pairs. A pair counts as different only when it differs at the 5% level at both ends and in the same direction.

- **A day later:** LaunchLab's other apps differ from all four others. Holm-adjusted p values at the high and low ends:
  - Pump.fun: 6e-9 and 2e-7
  - Meteora DBC: 2e-6 and 2e-5
  - Bonk.fun: 1e-6 and 9e-6
  - StonkFun: 0.015 and 0.004

  No other pair differs at both ends. Pump.fun against StonkFun gives 0.023 and 0.14, and Bonk.fun against StonkFun gives 0.020 and 0.073.
- **A week later:** LaunchLab's other apps differ from:
  - Pump.fun: 0.001 and 0.003
  - Meteora DBC: 0.0005 and 0.0015
  - StonkFun: 0.022 and 0.011

  They don't differ from Bonk.fun (0.070 and 0.13).
- **A month later:** no pair differs. The ranges all overlap.

The shown ranges don't overlap for LaunchLab against Pump.fun, Meteora DBC and Bonk.fun a day later, and against Pump.fun and Meteora DBC a week later.

## Is it robust within the sample?

- **Sampling.** LaunchLab and Pump.fun are both simple random samples, so for this pair the test's independence assumption holds. Meteora DBC's sample is clustered in 56 ten-minute windows, so its p values are too optimistic. That doesn't affect the LaunchLab-versus-Pump.fun result.
- **Spread.** LaunchLab's 46 day-one survivors come from 34 different hours and from all seven days. By day: 1 of 14, 4 of 148, 7 of 173, 12 of 180, 12 of 207, 5 of 83, 5 of 57. With any one day left out, LaunchLab against Pump.fun still gives p at or under 1.5e-7, so no single day drives the result.
- **The 4-hour margin.** 12 of LaunchLab's 46 survivors and 3 of Pump.fun's 7 dropped off within 4 hours after the 24-hour line. Without them it is 34 of 862 against 4 of 1,000, p 2e-8.
- **Launches CoinGecko couldn't find.** 137 of LaunchLab's 1,000 weren't found. If they all count as dropped off, it is 46 of 999 against 7 of 1,000, p 2e-8. Dropping the margin cases as well gives 34 of 999 against 4 of 1,000, p 3e-7.

So within that week the difference isn't luck, a single day, a few hours or the unfound launches.

## Why it still isn't a finding

1. **Trading alone.** Nothing in October was tested for liquidity at the 24-hour or 7-day mark, and for days past it can't be. In December's followed launches, the liquidity check at the mark removes most of the launches that lasted a day by trading:
   - LaunchLab's other apps: 22 down to 5
   - Meteora DBC: 42 down to 1
   - Pump.fun: 10 down to 3

   These figures are for launches sampled at a random time in their hour and judged a day after launch, 27 Nov 13:10 to 7 Dec 01:58 UTC, from `data/snapshot.json` of 8 Dec 01:58 UTC. "Trading" is the drop-off from trading alone (`Dt` where the snapshot has it, else `D`). Trading alone can overstate who lasted by a lot, and the overstatement differs from one launchpad to another.
2. **It doesn't repeat.** Here are the same December launches on October's basis, by trading alone:

   | Launchpad | Lasted a day | Share |
   |---|---|---|
   | Pump.fun | 10 of 1,173 | 0.9% |
   | Raydium LaunchLab, other apps | 22 of 1,090 | 2.0% |
   | Meteora DBC | 42 of 1,181 | 3.6% |
   | StonkFun | 24 of 998 | 2.4% |
   | Bonk.fun | 5 of 415 | 1.2% |

   Under the same Holm test, LaunchLab doesn't clearly beat Pump.fun in December (raw p 0.021, Holm-adjusted 0.14). Meteora DBC does (Holm-adjusted 7e-5), and StonkFun just does (0.044).

   LaunchLab's own share changed between the two periods: 46 of 862 in October against 22 of 1,090 in December, p 9e-5. Meteora DBC's changed the other way: 10 of 908 against 42 of 1,181, p 3e-4. Pump.fun's held: 7 of 1,000 against 10 of 1,173, p 0.81.

   With liquidity read at the mark, which is how the first tab counts, no pair differs in December.

   The rule-check block's `trading` counts (15 for LaunchLab, 24 for Meteora DBC) are lower than the 22 and 42 above. They use `D`, which takes a drop-off dated on Solana when that came first. `Dt` keeps the trading-only date, which matches October's basis.
3. **One week, one mix of apps.** LaunchLab's "other apps" row covers whichever apps launched there that week. A week of a busy app can move the row, and the December figures suggest that is what happened.
4. **Two of the five rows are unchecked.** Bonk.fun and StonkFun failed the calibration, so any claim that ranks them rests on a method not yet checked for them.

## What the page says now

The October tab's line is computed from its own rows with the first tab's test. It reads: "Judged by trading alone: a day later, Raydium LaunchLab (other apps) clearly beats Pump.fun, Meteora DBC, Bonk.fun and StonkFun; a week later, it clearly beats Pump.fun, Meteora DBC and StonkFun; a month later, no launchpad clearly beats another, and their ranges overlap." The October fold in How we count says how the line is computed. It also says the line describes that one week, judged by trading alone, and not how the launchpads compare today.

The first tab's line is unchanged while no pair differs ("No launchpad clearly beats another: their ranges overlap."). Where a pair does differ, the line now says which one leads instead of disappearing.

## What would make it a finding

At least one more past week, sampled the same way, would show whether a launchpad's lead lasts. A second week would cost about 150,000 Helius credits for the LaunchLab windows and about 10,000 CoinGecko calls, judging from the October run.

The steadier observation is Pump.fun: about 1 in 100 of its launches still trading a day later in both periods (0.7% and 0.9%). It is still only two periods.
