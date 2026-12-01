# SHED

Solana's long tail, drawn as a gecko.

Every scale on the gecko's tail is a Solana token launched in the last 30 days, oldest near the body and newest at the tip. When a token stops trading, its scale cracks off and falls into a pile of shed skin, the way a real gecko drops its tail to escape a predator. Press play and watch a month of launches grow the tail while most of it falls away.

Built for the Long Tail hackathon by CoinGecko API and Superteam (Analytics, Data & Media track).

## What you can do

- Watch the month play back, or drag the timeline to any day.
- Hover or tap a scale to see the token and whether it is still trading.
- Open a token's card: when it launched, its peak trading, and how long it lasted.
- Compare launchpads: the share of tokens still trading seven days after launch, with a survival curve for each.

## Run it locally

Requirements: Node 18 or later, and a CoinGecko API key on the Analyst plan or above (the onchain megafilter endpoint needs it).

```bash
git clone <this repo>
cd shed
cp .env.example .env          # then put your key in .env
node scripts/fetch-snapshot.mjs --limit 40   # quick test run, about 100 API calls
node scripts/fetch-snapshot.mjs              # full run, about 5,000 API calls
python3 -m http.server 8000   # or any static server
```

Open http://localhost:8000. Without `data/snapshot.json` the page runs on clearly labelled sample data.

## How it is deployed

The site is a static page. A scheduled GitHub Action (`.github/workflows/refresh-data.yml`) runs the fetch script twice a day with the key stored as the repository secret `COINGECKO_API_KEY`, and commits the new `data/snapshot.json`. The key never reaches the browser.

## How CoinGecko API is used

| Step | Endpoint | What it gives SHED |
|---|---|---|
| Sample launches | `/onchain/pools/megafilter` with `networks=solana`, `dexes=<launchpad>`, `sort=pool_created_at_desc` and pool-age windows | New pools on Pump.fun, Raydium LaunchLab (LetsBonk), Meteora DBC and Boop.fun, spread across every day of the window |
| Find where each token trades now | `/onchain/networks/solana/tokens/multi/{addresses}?include=top_pools` | Each token's main pool and its liquidity today, including the DEX pool a token moved to after leaving its bonding curve |
| Trading history | `/onchain/networks/solana/pools/{pool}/ohlcv/hour?aggregate=4` | 4-hour candles from launch to now, used to find when trading stopped and the token's peak |

A token counts as still trading when its main pool holds at least $1,000 of liquidity and it traded at least $100 in a 4-hour window during the last 24 hours. Otherwise it dropped off at its last active window. These thresholds live in `RULES` in `scripts/fetch-snapshot.mjs` and are shown on the page.

Data is credited as "Data powered by CoinGecko API" wherever it appears, following CoinGecko's attribution guide.

## How Solana is used

Everything SHED shows is Solana onchain data: tokens launched on Solana launchpads, their pools on Solana DEXes, and their trading history there.

## Project layout

```
index.html                     the page: gecko, timeline, launchpad survival, token cards
scripts/fetch-snapshot.mjs     builds data/snapshot.json from the CoinGecko API
data/snapshot.json             latest data (written by the script or the scheduled Action)
.github/workflows/             scheduled data refresh
.env.example                   where your API key goes (copy to .env)
```

## Built during the hackathon

All of SHED was built from 1 December 2026 onwards.
