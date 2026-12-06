<h1><img src="assets/shed-wordmark-on-bark.svg" alt="SHED" width="480"></h1>

**The long tail doesn't last long.**

Each scale is one Solana launchpad token.

Live: https://shedgecko.app

Built for the Long Tail hackathon by CoinGecko API and Superteam (Analytics, Data & Media track). All of SHED was built from 1 December 2026 onwards.

## The problem

Solana launchpads make new tokens all day. Trending pages, screenshots and friends show the ones that took off, so nobody sees what usually happens: most launches soon stop trading. SHED can't follow every launch, so it follows a sample: since 4 Dec, up to 6 launches an hour on each of five launchpads, picked at random times in the hour, never by how they did. It follows each one from its first days and shows what became of it, the dead included.

In a random sample of 1,000 Pump.fun launches from 25 to 31 Oct, 7 were still trading a day after launch by SHED's rule, judged by trading alone: unlike the launches SHED follows, they were not tested for liquidity at their 24-hour mark. The page never gives one rate for all launchpads together.

The whole method, every caveat and every count is in [docs/METHOD.md](docs/METHOD.md).

## Why a gecko

A gecko can drop its tail to escape. The tail snaps at built-in weak points, keeps wriggling to fool the hunter, and grows back shorter. Launchpad tokens go the same way: most drop off within a day, some keep twitching with small trades after they fall, and new ones grow every hour.

The biology, with its sources: [docs/research/tail-anatomy.md](docs/research/tail-anatomy.md).

## Run it locally

You need Node 18 or later. The repo carries the latest data, so the page runs without a key.

```bash
git clone https://github.com/atomiquest/shed
cd shed
cp .env.example .env          # keys go in .env, and nowhere else
python3 -m http.server 8000   # then open http://localhost:8000
```

**Wallet lookups and token logos** need the `api/` functions: run `npx vercel dev` instead of the static server. It needs a Vercel account, so run `npx vercel login` first; the first `npx vercel dev` then asks to link the folder to a Vercel project of your own.

**The data script** needs a CoinGecko API key on the Analyst plan or above in `.env` (the onchain megafilter endpoint needs it). For a quick test:

```bash
node scripts/fetch-snapshot.mjs --limit 40          # about 50 to 100 calls; writes a small data/snapshot.json
git checkout data/snapshot.json data/snapshot-cards # brings back the full data afterwards
```

A full run is `node scripts/fetch-snapshot.mjs`; its cost is in [METHOD.md](docs/METHOD.md#running-it-the-details).

**Solana RPC.** `SOLANA_RPC_URL` in `.env` is optional. Any Solana RPC works for the wallet lookups and the data script's pool reads; empty means the public mainnet RPC. `scripts/sample-30day.mjs` (the October sample) needs a Helius URL, set in the environment, because it lists Meteora DBC and Raydium LaunchLab launches with Helius's `getTransactionsForAddress`; without one it lists Pump.fun only, through the public RPC. An RPC URL can hold a key: treat it like the CoinGecko key.

Without `data/snapshot.json` the page runs on clearly labelled made-up sample data. Hosting, the data refresh and visit counting: [How it is deployed](docs/METHOD.md#how-it-is-deployed).

## The page

- **Top bar.** Links to each section, "Code on GitHub" and "Check your wallet".
- **The scene.** A gecko clings head-up to a tree; each scale is a launch SHED follows. A scale climbs the back while its token trades, turns pale and loosens shortly before it stops, then falls into the tail. A tail end full of the dead breaks off into a pile at the foot of the tree. The launches play back by themselves; pick the last day, week or 2 weeks.
- **What SHED found.** Five findings, one sentence each, every figure computed from the data files.
- **Survival by launchpad.** Two tabs. "Launches SHED follows": each launchpad's share still trading a day after launch (a week, once each has 100 launches a week old), with its sample size and 95% range; click a row to light up its scales. "October, a month later": 1-, 7- and 30-day survival from a random sample of one past week, listed from Solana so the dead are in it.
- **How we count.** Every rule and caveat once, in folds.
- **Built with.** The CoinGecko endpoints, the Solana reads, the code.
- **The wallet check.** Connect a wallet or paste an address, and the gecko becomes that wallet's: what's still trading, what stopped, the SOL left in rent deposits and, once it has enough launches, the wallet beside SHED's launches on the same launchpads.
- **The cards.** Every scale opens a token card. Token, wallet and gecko cards can be shared on X or saved as 1,200 × 630 pictures, each with the attribution.

The page in full detail: [What you can do](docs/METHOD.md#what-you-can-do).

## Screenshots

From the 5 Dec 2026, 07:42 UTC snapshot, taken with reduced motion by `node scripts/screenshots.mjs`. The live page has newer figures.

![The page at 1,440 px wide at the end of the playback, from the top bar down to the legend and the attribution. Left: the wordmark, the problem line, the sentence on what a scale is, the closing sentence "Last week: of 3,966 launches SHED followed, 3,961 dropped off; 5 still trading.", "Share this gecko", the Replay button, the period picker on "Last week", the timeline with its deep red bars, the line on how launches are picked and the data's time, and the wallet check. Right: the gecko head-up on a bark tree, a few deep red scales on its back between the age bands, the tail pale with the dead, two dropped tail ends lying at the foot of the tree, and under the scene the legend, the line saying the labels are SHED's, and "On-chain data powered by" with the GeckoTerminal lockup](docs/screenshots/end-1440.png)

*The end of the playback at 1,440 px wide: the whole first screen, the scene down to the pile of dropped tail ends, the legend and the attribution under it.*

![The "What SHED found" section at 1,440 px wide: four findings, two by two, each a sentence with a note under it. Pump.fun launches since 1 Nov and how many still traded on 4 Dec; the range of day-one survival across the launches SHED followed, depending on the launchpad; the looser rule's count beside SHED's; and the 1,000 October Pump.fun launches, of which 1 was still trading 30 days later. Under them, the line saying the labels are SHED's, a How we count link, and "On-chain data powered by" with the GeckoTerminal lockup](docs/screenshots/findings-1440.png)

*"What SHED found" at 1,440 px wide: the four findings, every figure computed by the page from the data files.*

![A token card for $XTEN, a launch that dropped off: its launchpad and launch date, its peak 4-hour volume, how long it lasted and why it stopped, a chart of its 4-hour trading volume from launch to drop-off, the data's time, the line saying the labels are SHED's, and "On-chain data powered by" with the GeckoTerminal lockup](docs/screenshots/token-card.png)

*A token card, as "Save image" gives it: the dropped-off launch with the highest peak 4-hour volume among those with at least four 4-hour candles.*

![The sample wallet's card: a gecko with a pattern and name of its own climbing a tree trunk, its counts of launchpad tokens, still trading and dropped off, the span of its launch dates, how many tail ends it shed, "Sample data, not real figures", and "On-chain data powered by" with the GeckoTerminal lockup](docs/screenshots/sample-wallet.png)

*The sample wallet's card. Its tokens are made up, and the made-up wallet changes from load to load, so its gecko and its name do too; the card says "sample" and "Sample data, not real figures".*

## How CoinGecko API is used

Every figure on the page is computed in code from the CoinGecko API (the Pro API, mostly its onchain endpoints), apart from what SHED reads on Solana itself. Nothing is typed by hand.

| What it feeds | Endpoint |
|---|---|
| Sampling launches on each launchpad, hour by hour | `/onchain/pools/megafilter`; `/onchain/networks/solana/dexes` confirms each launchpad's id |
| Where each token trades now: main pool, liquidity, 24-hour volume, logo | `/onchain/networks/solana/tokens/multi/{addresses}?include=top_pools` |
| When trading stopped, from 4-hour candles | `/onchain/networks/solana/tokens/{address}/ohlcv/hour?aggregate=4`, `/onchain/networks/solana/tokens/{address}/pools`, `/onchain/networks/solana/pools/{address}/ohlcv/hour` |
| Prices for the pools SHED reads on Solana | `/onchain/simple/networks/solana/token_price/{addresses}` |
| Prices at a launch's 24-hour mark | `/coins/{id}/market_chart/range` (SOL, USDC, USDT); hourly token candles for other quote tokens |
| Warning signs: holder count (and mint and freeze authority where SHED's read on Solana fails) | `/onchain/networks/solana/tokens/{address}/info` |
| The October sample, judged by mint address | `tokens/multi` (with `include_inactive_source=true`), `/onchain/networks/solana/pools/multi/{addresses}`, the candle endpoints |
| A wallet's tokens (addresses only, never a profit figure) and trades | `/onchain/wallets/{address}/pnl`, `/onchain/networks/solana/wallets/{address}/trades`, the token endpoints above |
| The SOL in a wallet's stopped token accounts, in dollars | `/simple/price` |

Each call, with its parameters, counts and limits: [CoinGecko API calls in full](docs/METHOD.md#coingecko-api-calls-in-full).

## How Solana is used

The hosted site and the data jobs read Solana through Helius's RPC (free plan).

- **Launch lists from Solana.** CoinGecko's launch listings drop dead pools after about a week, so the October sample lists one past week's launches from their creation transactions on Solana mainnet (`getSignaturesForAddress`, `getTransaction`, Helius's `getTransactionsForAddress`), drawn at random, never by how they did. Finding 1 counts every Pump.fun launch in its span from creation transactions too.
- **Pool reserves, read from accounts.** For every token at the trading bar, SHED reads its pools on Solana itself (`getMultipleAccounts`) and checks each account against its layout. That reading is the liquidity the "still trading" rule uses.
- **Pools at a launch's 24-hour mark,** rebuilt from the last transactions before the mark.
- **Mint accounts.** For every token still trading, SHED reads its mint account (`getMultipleAccounts`, parsed) for the authority warning sign: a mint or freeze authority still set, or a Token-2022 setting that lets someone tax, block or take transfers (a transfer fee someone can still change, transfer hook, permanent delegate, frozen by default, pausable). A fee no one can change shows on the token card as a fact, not a sign.
- **Wallet connect.** Any Solana wallet the browser provides, or any pasted address. SHED asks only for the public address and never asks a wallet to sign: the lookup is read-only.
- **Token accounts.** `getTokenAccountsByOwner` gives a wallet's tokens and the SOL locked as rent deposits in the accounts of tokens that stopped trading. SHED only reports it.

In full: [Solana reads in full](docs/METHOD.md#solana-reads-in-full).

## Attribution

Onchain data is credited as "On-chain data powered by" with the official GeckoTerminal lockup (`assets/GT-Lockup-1.svg`, unmodified, from CoinGecko's Brand Kit), linked to the CoinGecko API page, following CoinGecko's attribution guide: the lockup once on the page, under the scene after the legend, and on every card (the token cards, the wallet card and the gecko card from "Share this gecko"), since each card travels alone. Every other data section ("What SHED found", both tabs of "Survival by launchpad" and the wallet facts) carries a one-line text credit, "Source: GeckoTerminal", with the same link. Made-up sample data carries none. The "Built with" footer also links "Data powered by CoinGecko API" to the same page. "How we count" names the endpoints behind each figure. SHED is an independent hackathon entry; it is not made, endorsed or sponsored by CoinGecko, and the footer says so: "SHED is independent, not made or endorsed by CoinGecko."

"Still trading", "dropped off" and warning signs are SHED's labels, worked out from CoinGecko data. They are not CoinGecko's.

SHED describes what happened to launches. It doesn't tell anyone to buy, sell or hold anything.
