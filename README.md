# SHED

Solana's long tail, drawn as a gecko.

Live: https://shedgecko.vercel.app

Every scale on the gecko's tail is a Solana launchpad token SHED has followed since its first days, oldest near the body and newest at the tip. When a token stops trading, its scale cracks off and falls into a pile of shed skin, the way a real gecko drops its tail to escape a predator. Press play and watch the launches grow the tail while most of it falls away.

Built for the Long Tail hackathon by CoinGecko API and Superteam (Analytics, Data & Media track).

## What you can do

- Watch the launches play back, or drag the timeline to any day.
- Hover or tap a scale to see the token and whether it is still trading.
- Open a token's card: when it launched, its peak trading, and how long it lasted. Share it on X, or copy or save it as a picture (on phones, share the picture straight from the share sheet).
- Compare launchpads: the share of tokens still trading one week after launch, with a survival curve for each (one month after launch once the launches SHED follows are 30 days old, in late December).
- See what happened a month later: 1-, 7- and 30-day survival for each launchpad from a random sample of one past week's launches (25 to 31 Oct), each with its sample size and 95% range.
- Check your own wallet: connect a Solana wallet or paste any address, and your launchpad tokens become the gecko's tail.

## Run it locally

Requirements: Node 18 or later, and a CoinGecko API key on the Analyst plan or above (the onchain megafilter endpoint needs it).

```bash
git clone <this repo>
cd shed
cp .env.example .env          # then put your key in .env
node scripts/fetch-snapshot.mjs --limit 40   # quick test run, about 100 API calls; leaves data/registry.json as it is
node scripts/fetch-snapshot.mjs              # full run: a few hundred to about 1,500 API calls, growing with the launches followed
python3 -m http.server 8000   # or any static server
```

Open http://localhost:8000. Without `data/snapshot.json` the page runs on clearly labelled sample data. Wallet lookups need the `api/` function, so run `npx vercel dev` instead of a plain static server to try them locally. Set `SOLANA_RPC_URL` to use your own RPC instead of the public one.

## How it is deployed

- **Site and wallet API on Vercel.** `index.html` is served as a static page, and `api/wallet.js` runs as a serverless function with `COINGECKO_API_KEY` set as an environment variable.
- **Data refresh on GitHub Actions.** `.github/workflows/refresh-data.yml` runs the fetch script twice a day with the key stored as the repository secret `COINGECKO_API_KEY`, and commits the new `data/snapshot.json`. Vercel redeploys on each commit.

The key never reaches the browser.

## How CoinGecko API is used

| Step | Endpoint | What it gives SHED |
|---|---|---|
| Check launchpads | `/onchain/networks/solana/dexes` | Confirms each launchpad's dex id exists before sampling it |
| Sample launches | `/onchain/pools/megafilter` with `networks=solana`, `dexes=<launchpad>`, `sort=pool_created_at_desc` and pool-age windows | 2 new launches an hour on each launchpad (Pump.fun, Bonk.fun, StonkFun, Raydium LaunchLab, Meteora DBC), for every UTC hour since SHED started following them |
| Find where each token trades now | `/onchain/networks/solana/tokens/multi/{addresses}?include=top_pools` | Each token's main pool and its liquidity today, including the DEX pool a token moved to after leaving its bonding curve; the token's image and its USD volume in the last 24 hours, for the token card |
| Trading history | `/onchain/networks/solana/tokens/{address}/ohlcv/hour?aggregate=4` | 4-hour candles from launch to now (CoinGecko reads them from the token's most liquid pool; where that pool doesn't back the 24-hour volume, its launch and top pools' candles from `/onchain/networks/solana/pools/{address}/ohlcv/hour` are added), used to find when trading stopped and the token's peak |
| 30-day sample | `/onchain/networks/solana/tokens/multi/{addresses}?include=top_pools` (with `include_inactive_source=true` for addresses it doesn't return), `/onchain/networks/solana/pools/multi/{addresses}` and `/onchain/networks/solana/tokens/{address}/ohlcv/hour?aggregate=4` | Judges each launch in the onchain sample by its mint address: whether CoinGecko knows it, which launchpad CoinGecko files its launch pool under, and when its trading stopped, with the same rule as the main snapshot |
| Wallet lookups | `/onchain/networks/solana/tokens/multi/{addresses}?include=top_pools` and `/onchain/networks/solana/tokens/{address}/ohlcv/day` | For a connected wallet: which of its tokens came from a launchpad, where each trades now, and when it stopped |

A token counts as still trading when its main pool (its pool with the most liquidity on CoinGecko) holds at least $5,000 and at least $5,000 of the token traded in the last 24 hours (its 24-hour volume across all its pools from `tokens/multi`, or the sum of its 4-hour candles where that figure is missing, fails the run's check, or comes out more than 1.5 times what its candles show for the last 28 hours). The bars leave out tokens kept barely alive by tiny bot trades and pools with almost nothing in them. Otherwise it dropped off at the end of the last 4-hour candle that closed 24 hours with $5,000 of trading (one hour after launch if none did), or at the snapshot time if only its liquidity falls short. The wallet lookup uses the same bars, with daily candles for the drop-off day.

**Liquidity unknown.** CoinGecko reports about $0 of liquidity for Meteora DBC pools and for most of the Meteora DAMM v2 pools their tokens move to, even while they trade. In the 2 Dec 14:36 UTC run, 213 tokens failed only on liquidity; 151 of them (149 Meteora DBC, 2 Pump.fun) had a main pool reporting under $10 while trading a median $35,000 in 24 hours, and the token-wide `total_reserve_in_usd` was no help: under $10 for 145 of the 213, and CoinGecko defines it as only the token's own side of its pools (it was below the main pool's liquidity for 597 of 1,178 tokens in the 15:28 run), so SHED doesn't use it. In the dead-pool test, all 15 Meteora DBC pools created two hours earlier listed under $1,000 of liquidity, median $0, against a median $1,609 for 34 Pump.fun pools. So a reported liquidity under $10 is not treated as a measurement: SHED marks the token's liquidity as unknown, judges it by the trading bar alone, and shows it apart from "still trading", labelled "liquidity unknown". The limit: if such a token's pool really was emptied, it still shows as trading until its last 24 hours fall under $5,000. These thresholds live in `RULES` in `scripts/fetch-snapshot.mjs` and `api/wallet.js` and are shown on the page. "Still trading", "dropped off", loosening and copycat notes are SHED's labels worked out from CoinGecko data, not CoinGecko fields.

**Following launches from birth.** CoinGecko's launch listings drop dead pools once launches are about a week old, and a launch that died can't be found in them afterwards (our dead-pool test, `data/deadpool-test.json`). A look-back sample therefore flatters older launches. In the 2 Dec 14:36 UTC snapshot, which still sampled 60 days back, the share of look-back launches still trading a day after launch was 0.2% (1 of 477) for launches 1 to 6 days old, 0 of 94 at 6 to 7 days, then 10% (44 of 434) at 7 to 14 days and 25% (419 of 1,682) at 14 to 60 days. So SHED shows only launches it can judge fairly, and nothing else:

- **Followed from birth.** Every run samples each UTC hour of launches since the previous run, 2 launches an hour on each launchpad, adds them to `data/registry.json` and re-checks every launch there on every run. SHED has followed launches this way since 1 Dec.
- **Backfill.** When this method started, SHED also sampled the launches from the days before, up to six days old, while every pool was still listed, and follows them the same way. The bias check for this, on the same snapshot: launches sampled looking back but under 6 days old lasted a day 0.2% of the time (1 of 477), launches followed from birth 2% (1 of 50, a small sample). Both are low, with none of the jump that starts at 7 days.

The snapshot marks each launch (`f: 1` followed from birth, `f: 2` backfilled) and gives the span (`backfill_from`, `backfill_to`). Week-one survival needs launches at least a week old and one-month survival launches 30 days old: the snapshot's `week_from` and `month_from` say when each starts, and the page shows those dates until then.

Onchain data is credited as "On-chain data powered by" with the official GeckoTerminal lockup for dark backgrounds (`assets/GT-Lockup-1.svg`, unmodified, from CoinGecko's Brand Kit), linked to the CoinGecko API page, directly under the gecko and on every token card, following CoinGecko's attribution guide. The footer also credits "Data powered by CoinGecko API". Each section names the endpoints behind it.

## Which launchpads

SHED compares five Solana launchpads, named the way CoinGecko lists them. CoinGecko files every pool under a DEX id. Pump.fun is one launch program and one id. Bonk.fun and StonkFun are apps reported to launch their tokens on Raydium LaunchLab, and CoinGecko gives each its own id, so `raydium-launchlab` holds the LaunchLab launches it does not credit to an app. Meteora DBC works the same way: Bags, which launches on it, has its own id.

We counted one day of new pools on every launchpad-like Solana DEX id (1 Dec 09:50 to 2 Dec 09:50 UTC, with `/onchain/pools/megafilter`; results in `data/coverage.json`):

| Launchpad in SHED | CoinGecko DEX id | New pools that day |
|---|---|---|
| Pump.fun | `pump-fun` | about 39,000 (at least 28,188 counted) |
| Meteora DBC | `meteora-dbc` | 2,208 |
| Bonk.fun | `letsbonk-fun` | 1,032 |
| StonkFun | `stonkfun` | 988 |
| Raydium LaunchLab (launches not credited to an app) | `raydium-launchlab` | 431 |

Together these five made 99.8 to 99.9% of that day's new launchpad pools. Left out: Bags.fm (38 pools), Moonshot (13), Moonit (4), and Boop.fun, for which the API returned no pools. PumpSwap (3,221) is where Pump.fun tokens trade after graduating, not a launchpad.

Read the comparison with two limits in mind:

- **Same number an hour, not the same share.** SHED samples up to 2 launches an hour from every launchpad, so each row is that launchpad's own figure and rows can be compared. But 2 an hour is a far smaller share of Pump.fun's launches than of the others'. So SHED gives no survival figure for all launchpads together: an unweighted total would mostly count the smaller launchpads, and weighted by launches it would be about Pump.fun's own row.
- **One day.** The counts are a snapshot of the mix, not a trend. Bonk.fun made 68% of its day's pools in three hours.

Background, the counting method and sources: `docs/research/launchpads.md`.

## How Solana is used

- **Solana onchain data.** Everything SHED shows is about Solana: tokens launched on Solana launchpads, their pools on Solana DEXes, and their trading history there.
- **Onchain launch list for 30-day survival.** CoinGecko's launch listings drop dead pools after about a week, so a month-old launch that died can't be found in them. SHED's "A month later" figures therefore start from Solana itself: `scripts/sample-30day.mjs` reads every launch on the five launchpads between 25 and 31 Oct from Solana mainnet creation transactions, through Helius RPC (`SOLANA_RPC_URL`, a repository secret). For Pump.fun it pages `getSignaturesForAddress` on the Pump.fun mint authority and reads a seeded random 1,000 creations with `getTransaction`. For Meteora DBC and Raydium LaunchLab (which also runs Bonk.fun and StonkFun, told apart by the platform config in each creation) it reads all program transactions in randomly ordered 10-minute windows with Helius's `getTransactionsForAddress` and keeps the creations. Each launch is then judged with CoinGecko by its mint address. Before the November sample, the same code draws a sample for hours SHED followed from birth in December and checks that every followed launch is in the onchain list with the same launchpad; launchpads without enough followed launches are shown with a note. The full sample, with every sampled mint and its creation signature, is in `data/sample-30day.json`; the page reads the copy of its figures in `data/sample-30day-summary.json` (`scripts/summarize-sample.mjs`). The job runs in GitHub Actions (`.github/workflows/sample-30day.yml`, by hand or when the script changes) and never prints the RPC URL, which holds a key.
- **Wallet connect.** Visitors connect a Solana wallet (Phantom, Solflare or Backpack) or paste an address. The server reads the wallet's token accounts from Solana RPC (`getTokenAccountsByOwner`, for both the Token and Token-2022 programs), including tokens sold down to zero, then checks each one with CoinGecko. The gecko's tail becomes that wallet's launchpad tokens.

## Project layout

```
assets/GT-Lockup-1.svg         official GeckoTerminal lockup (Brand Kit), used for attribution
index.html                     the page: gecko, timeline, launchpad survival, token cards, wallet view
api/wallet.js                  serverless wallet lookup (Solana RPC + CoinGecko)
api/logo.js                    same-origin copy of a token's logo (CoinGecko and GeckoTerminal image hosts only), so the token card can be saved as a picture
scripts/fetch-snapshot.mjs     builds data/snapshot.json from the CoinGecko API
scripts/sample-30day.mjs       the 30-day sample: launches listed from Solana mainnet (Helius RPC), judged with the CoinGecko API
scripts/summarize-sample.mjs   copies the sample's figures into data/sample-30day-summary.json for the page
data/snapshot.json             latest data (written by the script or the scheduled Action)
data/registry.json             every launch SHED follows (from birth or backfilled), added to on every run
data/sample-30day.json         the 30-day sample: every sampled launch, the calibration and the results
.github/workflows/             scheduled data refresh
.env.example                   where your API key goes (copy to .env)
```

## Built during the hackathon

All of SHED was built from 1 December 2026 onwards.
