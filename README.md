# SHED

Solana's long tail, drawn as a gecko.

Every scale on the gecko's tail is a Solana token launched in the last 60 days, oldest near the body and newest at the tip. When a token stops trading, its scale cracks off and falls into a pile of shed skin, the way a real gecko drops its tail to escape a predator. Press play and watch a month of launches grow the tail while most of it falls away.

Built for the Long Tail hackathon by CoinGecko API and Superteam (Analytics, Data & Media track).

## What you can do

- Watch the month play back, or drag the timeline to any day.
- Hover or tap a scale to see the token and whether it is still trading.
- Open a token's card: when it launched, its peak trading, and how long it lasted.
- Compare launchpads: the share of tokens still trading one week and one month after launch, with a survival curve for each.
- Check your own wallet: connect a Solana wallet or paste any address, and your launchpad tokens become the gecko's tail.

## Run it locally

Requirements: Node 18 or later, and a CoinGecko API key on the Analyst plan or above (the onchain megafilter endpoint needs it).

```bash
git clone <this repo>
cd shed
cp .env.example .env          # then put your key in .env
node scripts/fetch-snapshot.mjs --limit 40   # quick test run, about 100 API calls
node scripts/fetch-snapshot.mjs              # full run, 60 days, about 5,000 API calls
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
| Sample launches | `/onchain/pools/megafilter` with `networks=solana`, `dexes=<launchpad>`, `sort=pool_created_at_desc` and pool-age windows | 20 new pools a day on each launchpad (Pump.fun, Bonk.fun, StonkFun, Raydium LaunchLab, Meteora DBC), spread across 60 days |
| Find where each token trades now | `/onchain/networks/solana/tokens/multi/{addresses}?include=top_pools` | Each token's main pool and its liquidity today, including the DEX pool a token moved to after leaving its bonding curve; the token's image and its USD volume in the last 24 hours, for the token card |
| Trading history | `/onchain/networks/solana/tokens/{address}/ohlcv/hour?aggregate=4` | 4-hour candles across all of a token's pools, from launch to now, used to find when trading stopped and the token's peak |
| Wallet lookups | `/onchain/networks/solana/tokens/multi/{addresses}?include=top_pools` and `/onchain/networks/solana/tokens/{address}/ohlcv/day` | For a connected wallet: which of its tokens came from a launchpad, where each trades now, and when it stopped |

A token counts as still trading when its main pool holds at least $5,000 of liquidity and at least $5,000 of the token traded in the last 24 hours (its 24-hour volume across all its pools from `tokens/multi`, or the sum of its 4-hour candles where that figure is missing or fails the run's check). The bars leave out tokens kept barely alive by tiny bot trades and pools with almost nothing in them. Otherwise it dropped off at the end of the last 4-hour candle that closed 24 hours with $5,000 of trading (one hour after launch if none did), or at the snapshot time if only its liquidity falls short. The wallet lookup uses the same bars, with daily candles for the drop-off day. These thresholds live in `RULES` in `scripts/fetch-snapshot.mjs` and `api/wallet.js` and are shown on the page. "Still trading", "dropped off", loosening and copycat notes are SHED's labels worked out from CoinGecko data, not CoinGecko fields.

**Following launches from birth.** Token listings drop dead pools over time, so a look-back sample over-represents survivors: in our first 60-day run, week-one survival rose from about 2% for launches one to two weeks old to 14–21% for launches five to eight weeks old, while the number of older Raydium LaunchLab and Meteora DBC pools returned shrank sharply. So every run also records launches from the previous 12 hours (`data/registry.json`) and keeps re-checking each one. Survival figures use only launches from the last 14 days plus every launch followed from birth; one-month survival appears once at least 50 followed launches are 30 days old.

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

- **Equal sampling.** Every launchpad is sampled at the same rate (20 launches a day looking back, and 2 an hour followed from birth), so launchpads compare fairly with each other. A figure for all launchpads together counts each one equally, though Pump.fun made close to nine in ten of the day's launches.
- **One day.** The counts are a snapshot of the mix, not a trend. Bonk.fun made 68% of its day's pools in three hours.

Background, the counting method and sources: `docs/research/launchpads.md`.

## How Solana is used

- **Solana onchain data.** Everything SHED shows is about Solana: tokens launched on Solana launchpads, their pools on Solana DEXes, and their trading history there.
- **Wallet connect.** Visitors connect a Solana wallet (Phantom, Solflare or Backpack) or paste an address. The server reads the wallet's token accounts from Solana RPC (`getTokenAccountsByOwner`, for both the Token and Token-2022 programs), including tokens sold down to zero, then checks each one with CoinGecko. The gecko's tail becomes that wallet's launchpad tokens.

## Project layout

```
assets/GT-Lockup-1.svg         official GeckoTerminal lockup (Brand Kit), used for attribution
index.html                     the page: gecko, timeline, launchpad survival, token cards, wallet view
api/wallet.js                  serverless wallet lookup (Solana RPC + CoinGecko)
scripts/fetch-snapshot.mjs     builds data/snapshot.json from the CoinGecko API
data/snapshot.json             latest data (written by the script or the scheduled Action)
data/registry.json             launches followed from birth, added to on every run
.github/workflows/             scheduled data refresh
.env.example                   where your API key goes (copy to .env)
```

## Built during the hackathon

All of SHED was built from 1 December 2026 onwards.
