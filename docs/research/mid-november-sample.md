# An unbiased older sample for 30-day survival (data-analyst, 2 Dec)

Time-boxed check from docs/PLAN.md. Read-only: about 300 public RPC calls, no CoinGecko calls, no accounts, no keys.

## Recommendation

**Pump.fun only, from the public Solana RPC, no account needed.** Pump.fun's mint-authority PDA `TSLvdd1pWpHVjahSpsvCXUbgwsL3JAcvokwaKt1eokM` is touched only by creation transactions. `getSignaturesForAddress` on it, paged with `before`, lists every Pump.fun launch. We list a whole week, draw a seeded simple random sample, read each mint with `getTransaction`, and judge each mint with CoinGecko by address (tokens/multi plus token OHLCV) under rule B.

**Change the week.** A launch from 15 Nov is only 30 days old at 23:59 on 15 Dec, after the demo and the submission. Use a week that ended at least 30 days before the run. **25 Oct to 1 Nov** gives 30-day figures this week (history at 25 Oct is proven below). Re-run on 12 Dec for **5 to 12 Nov** if a more recent week is wanted.

The other launchpads (Raydium LaunchLab, Bonk.fun, StonkFun, Meteora DBC) have no creation-only account, so the free path can't list them. The page says "Pump.fun only" next to the figure.

## Proven by test (public RPC, 2 Dec)

- **History depth.** I jumped to 25 Oct, 8 Nov and 16 Nov by taking a signature from `getBlock` (signatures only) at a slot of that time and passing it as `before`. Each jump returned a full page of 1,000 creation signatures.
- **Only creations.** I sampled 45 listed transactions, spread across 25 Oct, 8 Nov and 2 Dec. All 45 were Pump.fun `CreateV2` with exactly one Token-2022 `initializeMint2`, including launches wrapped by third-party routers. Failed transactions are listed too (5 to 9%) and are filtered by `err`. I saw no legacy `create`. 45 of 45 means non-creations are under about 7% (95% upper bound), and the script must still skip them.
- **Finds launches we know.** 10 Pump.fun mints were drawn from data/registry.json (1 to 2 Dec). For 9, the mint's first transaction is the creation, it includes the PDA, its `initializeMint2` mint is the registry mint, and its signature appears in the PDA's listing. The 10th has over 5,000 transactions, so its creation wasn't reached. That case is inconclusive, not a miss.
- **Event authority is no use.** `Ce6TQqeHC9p8KetsN6JsjHK7UTZk7nasjjnr7XxXp9F1` also emits trade events: 1,000 signatures in 1 second.
- **Rate.** About 1,400 to 1,750 successful Pump.fun creations an hour: 1,407/h on 8 Nov, 1,393/h on 2 Dec 12:00 and about 1,740/h at 15:00. A week is about 250,000 to 320,000 signatures, or about 250 to 320 pages.
- **Limits.** The public RPC counts each method separately: 10 calls per 10 s (`x-ratelimit-method-limit: 10`). Faster calls get HTTP 429 "Too many requests for a specific RPC call" with `retry-after: 10`. At one call per 1.1 s per method I hit no 429s.
- **Pump.fun creations CoinGecko doesn't list.** In the dead-pool test's window (2 Dec 12:27:05 to 12:29:00), Pump.fun made 42 successful creations onchain, while megafilter listed 34 pools two hours later (81%). The onchain list is wider than CoinGecko's listing. This is one 2-minute window, so the share is rough.
- **No creation-only account on the other launchpads.** I checked every account in one creation transaction per launchpad, then sampled 6 transactions on each shared candidate:
  - LaunchLab platform config `EUyfy75…`: buys and sells.
  - Bonk.fun platform config `FfYek5…`: swaps.
  - StonkFun-side accounts `2qmiL7…` and `AZizBj…`: mostly swaps.
  - Correction (2 Dec, later probe): neither `2qmiL7…` nor `AZizBj…` is a platform config. A LaunchLab creation's platform config is account 3: StonkFun uses `6BwHHDg3u1854jC8PDLXvR4spTcLNaoBxLJNGC4nTESt` and `4E876qZTE9FJMrBzgVtBrSrzz2TLivB5Y5QXPjB4gZL7`, Bonk.fun `FfYek5…` and `BuM6KDpWiTcxvrpXywWFiw45R2RNH8WURdvqoTDV1BW4` (names stored in the accounts). scripts/sample-30day.mjs uses these
  - DBC config `RwcYmE…`: swaps, fee claims and migration.
  - Programs and event authorities are the busiest accounts: LaunchLab about 12,000 transactions an hour, DBC about 8,600.

## Inferred, not tested

- **Helius (needs a free account and key).** Its docs, read 2 Dec, list `getTransactionsForAddress` with blockTime filters and full transactions at 10 credits per 100. The Free plan gives 1M credits a month at 10 req/s, and the docs mark only `getTransfersByAddress` as Developer+. Whether a Free key can read November history wasn't tested, since there was no key. If it can, listing the full week costs about 350k credits: about 2,000 LaunchLab calls and 1,450 DBC calls at 100 credits each. That would add the other launchpads. It's also the fallback RPC for the Pump.fun path (1 credit per call).
- **Dune.** Free is view-only: no query execution and no API. The trial is 7 days with 2,500 credits and a card hold. Analyst is $75/month. Not needed.
- **Bitquery.** Self-serve plans get only the realtime dataset (hours to days). Archive needs a paid add-on. No.
- **Old dead tokens.** By-address lookups should still find them: the dead-pool test got 16 of 16 dropped-off tokens back, 10 of them over 14 days old. That isn't proven for a mid-November or late-October sample, so the run measures it.

## Calls and hours (5,000 Pump.fun launches plus a 2,000-launch December calibration)

| Step | Calls | Wall clock |
|---|---|---|
| Slot search and anchors | about 30 | 1 min |
| Signature pages (one week, plus calibration days) | about 300 plus about 30 a day | 10 to 15 min |
| `getTransaction`, one per sampled launch | 7,000 | about 2 h (1 call/s) |
| CoinGecko tokens/multi (30 a call) | about 240 | 1 min |
| CoinGecko token OHLCV, plus a pool fallback where needed | 7,000 to 14,000 | 20 to 40 min at about 400/min |

In total that's about 2.5 to 3 hours, about 7,000 RPC calls (no account), and 7,200 to 14,200 CoinGecko calls (1.5 to 3% of the 500k monthly).

## Fairness design and check

- **Sampling.** List the whole week, keep successful transactions, shuffle with a published seed and take the first N (here 5,000). Every creation has the same chance, so the draw doesn't depend on outcome. Store each signature with its mint so anyone can check the list.
- **Frame.** Judge only mints that CoinGecko returns by address, the same frame as f: 1 (launches CoinGecko listed). Report the mints CoinGecko doesn't return as their own count. If that share is higher than in the calibration sample, CoinGecko has forgotten old tokens. Then show both bounds: unfound counted as dead, and unfound excluded.
- **Check before use.**
  1. Coverage: every f: 1 Pump.fun mint in the calibration days must be in the onchain list.
  2. Calibration: run the same method on Pump.fun creations from the f: 1 days in December. Its day-one survival (the rule-B trading bar from 4-hour candles) and its found share must match f: 1 Pump.fun within a Fisher exact test.
  3. Report the November sample's day-one survival next to the f: 1 figure. A gap there can be the market, not the method.
- **Today's numbers.** From data/snapshot.json, 14:36 UTC. That's still the old 60-day format, since the fair-set run hasn't landed. Day-one survival under rule B:
  - Pump.fun followed from birth (f: 1): 1 of 16.
  - Pump.fun launches 1 to 7 days old: 1 of 136 (0.7%).
  - All launchpads 1 to 7 days old: 2 of 621 (0.3%).
- **Power.** At these rates the check catches only gaps of about 2 to 3 times. A 30-day figure from 5,000 launches will be a small count, so show it with its n and interval. The biased look-back's 31 of 1,037 at 30 days is not a benchmark.

## Risks

- The public RPC may throttle or block GitHub runner IPs. This wasn't tested from Actions. Fallbacks: atomiquest runs the no-key listing step locally, or a free Helius key goes in as the RPC URL secret.
- f: 1 takes 2 launches an hour from megafilter's newest page of 20. For Pump.fun that's roughly the last minute of each hour, so f: 1 isn't spread over the hour. Compare whole days.
- Liquidity can only be judged today (as in the main method). Pump.fun only. Pump.fun could change its create instruction: the PDA stays, and parsing reads `initializeMint2`.

## GitHub Action

Make it a one-off `workflow_dispatch` job (timeout 300 min) with two steps:

1. **Listing.** No secrets: the public RPC, or `SOLANA_RPC_URL` from an optional secret, never echoed because a Helius URL contains its key. Writes the sample (signature, mint, time, seed) to `data/`.
2. **Judging.** `COINGECKO_API_KEY` comes from `secrets`, as in refresh-data.yml. Writes the survival file with n, found and unfound counts, day-one, week and 30-day figures, and the calibration result. Commits data files only.

**Attribution.** "Launch list: Pump.fun creation transactions on Solana mainnet (Solana RPC). Trading and liquidity: CoinGecko API." Never "CoinGecko's launches".
