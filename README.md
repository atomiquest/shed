<h1><img src="assets/shed-wordmark-on-bark.svg" alt="SHED" width="480"></h1>

**The long tail doesn't last long.**

**What SHED found** (from the snapshot of 12 Dec 2026, 09:32 UTC, unless a line gives its own dates; the live page refreshes about four times a day):

- **Most day-one survivors had under $5,000 in their pools.** Of 146 launches that kept trading for a day, from 7,245 picked at random, 21 still had $5,000 in their pools at the 24-hour mark, read on Solana by SHED; 122 were read under it by then and 3 couldn't be checked.
- **The rule decides who counts as alive.** Of the 3,912 launches SHED followed from 5 to 12 Dec, a loose rule ($1,000 in the pool by CoinGecko's figure, $100 traded in a day) would count 307 still trading at the snapshot. SHED's rule ($5,000 of each, with the pool read on Solana) counts 7. Most of the difference traded under $5,000 a day.
- **SHED's warning signs didn't tell who lasted.** Of the Pump.fun launches still trading on 4 Dec, 8 of 30 with signs and 90 of 246 without still traded on 11 Dec (Fisher's exact test, p = 0.32).
- **One launchpad stood out in October; recent launches are too few to tell.** Judged by trading alone, about 2 in 100 Raydium LaunchLab launches outside Bonk.fun and StonkFun from 25 to 31 Oct lasted a week, against about 2 in 1,000 on Pump.fun (not clearly apart from Bonk.fun); by SHED's stricter rule, 3 of 4,341 launches since 26 Nov lasted a week, too few to tell the launchpads apart.
- **Almost none last a month, in either week checked.** Of 1,000 Pump.fun launches picked at random from 25 to 31 Oct, 1 still traded 30 days later; of 1,000 from 5 to 12 Nov, none did (judged by trading alone; listed from Solana, so the dead are counted).

SHED draws Solana's launchpad tokens as a gecko clinging to a tree. Each scale is one Solana launch. It climbs the gecko's back while the token trades and falls into the tail when it stops. Launch lists drop dead tokens after about a week; SHED follows each launch from its first days, so the dead stay counted.

Live: https://shedgecko.app (shedgecko.vercel.app still serves the same site)

Demo video (1:07, on X): https://x.com/atomiquest/status/2130711759648432457

The video's figures are from the 8 Dec 2026, 22:33 UTC snapshot. The live page refreshes about four times a day, so its counts differ.

Built for the Long Tail hackathon by CoinGecko API and Superteam (Analytics, Data & Media track), from 1 December 2026 onwards.

## Who it's for

- **People making a launch, comparing launchpads.** How often each launchpad's launches kept trading, every launchpad judged by the same rule, counts first.
- **Anyone checking a wallet or a token.** Connect a wallet, or paste a wallet's or a token's address. SHED shows which launchpad tokens in a wallet still trade, by SHED's rule, or what became of one token. Read-only: it never asks you to sign.
- **Writers covering how long launches last.** The counts, the whole method in [docs/METHOD.md](docs/METHOD.md), and token, wallet and gecko cards to share.

## Run it locally

You need Node 18 or later. The repo carries the latest data, so the page runs without a key.

```bash
git clone https://github.com/atomiquest/shed
cd shed
cp .env.example .env          # keys go in .env, and nowhere else
python3 -m http.server 8000   # then open http://localhost:8000
```

**Wallet lookups and token logos** need the `api/` functions: run `npx vercel login`, then `npx vercel dev` instead of the static server; its first run links the folder to a Vercel project of your own.

**The data script** needs a CoinGecko API key on the Analyst plan or above in `.env` (the onchain megafilter endpoint needs it). A quick test:

```bash
node scripts/fetch-snapshot.mjs --limit 40          # about 50 to 100 calls; writes a small data/snapshot.json
git checkout data/snapshot.json data/snapshot-cards # brings back the full data afterwards
```

A full run is `node scripts/fetch-snapshot.mjs`; its cost is in [METHOD.md](docs/METHOD.md#running-it-the-details).

**Tests.** `npm test` runs five offline checks, no key needed: which pools are a token's own market, the census recheck against a stand-in for CoinGecko and Solana, the token check against stand-ins, the October sample's calibration verdict and the merge of its later round, and a pin of the gecko that 20 made-up addresses get (a wallet's gecko must never change). The gecko pin opens the page in Chromium, so it needs Playwright: `npm i -D playwright && npx playwright install chromium` first.

**Solana RPC.** `SOLANA_RPC_URL` is optional: any Solana RPC works, and empty means the public mainnet RPC. It can hold a key, so treat it like the CoinGecko key. The October sample's script needs a Helius URL ([details](docs/METHOD.md#running-it-the-details)).

Without `data/snapshot.json` the page runs on made-up sample data, labelled as sample. Hosting and the data refresh: [How it is deployed](docs/METHOD.md#how-it-is-deployed).

## What SHED follows

SHED can't follow every launch, so it follows a sample: up to 6 launches an hour on each of five launchpads (fewer in the hours before 28 Nov, 15:00 UTC), never picked by how they did. From 3 Dec each is picked at a random time in its hour, and the hours then still under 6 days old were drawn again the same way, so most followed launches were picked so; the rest were picked as the newest of their hour, mostly late in it. Only random-time picks count toward day-one figures, and the earliest hours hold fewer. How we count, "Which launches", gives the count.

For one week in late October, SHED listed each launchpad's launches from Solana itself, so the dead are in the list, and judged a random sample of them (all of Bonk.fun's) by trading alone; the page shows what became of them. It never gives one rate for all launchpads together.

Why a gecko: a gecko can drop its tail to escape, and grows it back ([the biology](docs/research/tail-anatomy.md)).

## The page

- **The scene.** Each scale is one launch: it climbs the gecko's back while its token trades and falls into the tail when it stops; Play replays the period, the timeline rewinds, the scene zooms to 4× ([the scene](docs/METHOD.md#the-scene), [reading the gecko](docs/METHOD.md#reading-the-gecko-what-carries-data-and-what-doesnt)).
- **The period picker.** The last day, the last week or 2 weeks; the numbers block and the scene count only that period's launches ([what you can do](docs/METHOD.md#what-you-can-do)).
- **The launchpad rows.** "Survival by launchpad": a small gecko per launchpad, counts first; tap one and the big gecko becomes that launchpad's ([survival by launchpad](docs/METHOD.md#survival-by-launchpad)).
- **The wallet or token check.** Connect a wallet or paste a wallet's or a token's address: a wallet's tokens become the gecko's scales, a token gets its card, judged live by the same rule ([the token check](docs/METHOD.md#the-token-check)).
- **The cards.** Token, wallet and gecko cards to share on X or save as pictures, with the attribution (made-up sample cards carry none) ([what you can do](docs/METHOD.md#what-you-can-do)).
- **How we count.** "In short", then every rule and caveat once in six folds; earlier on the page, "What SHED found" gives four findings ([how we count, in full](docs/METHOD.md#how-we-count-in-full)).

## The method in brief

The whole method, every caveat and every count: [docs/METHOD.md](docs/METHOD.md).

- **Still trading** (SHED's label): a pool holds at least $5,000, read on Solana by SHED, and at least $5,000 traded in the last 24 hours. A failed read never counts as a pass. A launch under a day old whose trading hasn't reached the bar yet is "too young to tell", too early to judge by this rule: counted apart from "dropped off" everywhere, in wallets too, and judged once it is a day old. A launch that fails on liquidity drops off at any age.
- **Fair survival.** CoinGecko's launch listings drop dead pools after about a week, so survival figures use only launches followed from birth (since 1 Dec) or under a week old when first sampled. 30-day figures can't start before 31 Dec.
- **Warning signs.** Four plain facts, never a score; one is the authority sign, and it now comes from the chain. SHED reads each token's mint account on Solana (`lib/onchain-mint.js`) for its mint and freeze authority, in place of CoinGecko's fields, which stand in only where the read fails. Token-2022 settings that let someone tax, block or take transfers count toward the same sign: a transfer fee while someone other than the launchpad holds its fee authority, a transfer hook, a permanent delegate, accounts frozen by default, pausable. A fee no one can change, or one whose setting the launchpad itself holds (traced on Solana, `lib/launchpad-accounts.js`), is a plain fact, not a sign, told in docs/METHOD.md, "The four warning signs"; a fee anyone else can raise stays a sign. Wording: the page's "Warning signs" fold; [details](docs/METHOD.md#warning-signs).
- **The warning-sign recheck.** The census of 4 Dec counted the Pump.fun launches still trading that day. On 11 Dec a hand-run workflow (`census-recheck.yml`) judged them again by the same rule. At these sizes the signs didn't tell who lasted: 8 of 30 with signs still traded, 90 of 246 without ([details](docs/METHOD.md#do-the-signs-tell-who-lasts-the-recheck)).

## Screenshots

From the live site, the 12 Dec 2026, 09:32 UTC snapshot, the classic gecko (`node scripts/capture.mjs`, retaken 12 Dec).

![The first screen at the end of the playback, 1,440 px wide: the tagline, the counts for last week (launches followed, dropped off, too young to tell, still trading) on the left; the gecko with red marks on its back, its pale tail, dropped tail ends and the GeckoTerminal lockup on the right](docs/screenshots/end-1440.png)

*The end of the playback, 1,440 px wide (12 Dec 2026, 09:32 UTC).*

![A tail end full of dead tokens breaking off and falling to the foot of the tree, in the "Last day" playback](docs/screenshots/tail-end.gif)

*A tail end breaks off ("Last day", 4 seconds; 12 Dec 2026, 09:32 UTC).*

![A token card for a launch that dropped off, with its 4-hour volume chart and the GeckoTerminal lockup](docs/screenshots/token-card.png)

*A token card, as "Save image" gives it (12 Dec 2026, 09:32 UTC).*

![The sample wallet's card: its gecko, its name, its counts and "Sample data, not real figures"](docs/screenshots/sample-wallet.png)

*The sample wallet's card. Its tokens are made up, and the card says so.*

## How CoinGecko API is used

Every figure on the page is computed in code from the CoinGecko API (the Pro API, its on-chain endpoints) or SHED's own reads on Solana. Nothing is typed by hand. What SHED gets, and from where:

- New launches on five launchpads, from megafilter (`/onchain/pools/megafilter`)
- Where each token trades, its pools and 24-hour volume, from `/onchain/networks/solana/tokens/multi/{addresses}`, `/onchain/networks/solana/pools/multi/{addresses}` and a token's pools (`/onchain/networks/solana/tokens/{address}/pools`)
- Each launch's trading history, from 4-hour and daily OHLCV (`/onchain/networks/solana/tokens/{address}/ohlcv/hour?aggregate=4`, `.../ohlcv/day`, and the same for a pool)
- Prices for the pools SHED reads, now and at the 24-hour mark, from `/onchain/simple/networks/solana/token_price/{addresses}` and `/coins/{id}/market_chart/range` (SOL, USDC, USDT)
- Warning signs, from token info (`/onchain/networks/solana/tokens/{address}/info`)
- A wallet's launchpad tokens, from wallet PnL and trades (`/onchain/wallets/{address}/pnl`, the token list only, never a profit figure, and `/onchain/networks/solana/wallets/{address}/trades`)
- The SOL price, from simple price (`/simple/price`)
- Each launchpad's id on CoinGecko, from dexes (`/onchain/networks/solana/dexes`)

Data powered by [CoinGecko API](https://www.coingecko.com/en/api?utm_source=shed&utm_medium=referral). Each call, with its parameters, counts and limits: [CoinGecko API calls in full](docs/METHOD.md#coingecko-api-calls-in-full).

## How Solana is used

SHED reads Solana through Helius RPC:

- Launch counts and lists, from creation transactions (`getSignaturesForAddress`, `getTransaction`, Helius's `getTransactionsForAddress`)
- Pool reserves now and at each launch's 24-hour mark (`getMultipleAccounts`; at the mark, rebuilt from the last transactions before it)
- Mint accounts, for warning signs (`getMultipleAccounts`)
- A wallet's token accounts (`getTokenAccountsByOwner`). Any Solana wallet connects read-only, and SHED never asks you to sign. A pasted address is told apart as a token or a wallet with `getAccountInfo`.

The code is public, with setup above. Hosted on Vercel; the data refreshes about four times a day through a GitHub workflow. In full: [Solana reads in full](docs/METHOD.md#solana-reads-in-full).

## Attribution

Onchain data is credited as "On-chain data powered by" with the official GeckoTerminal lockup (`assets/GT-Lockup-1.svg`, unmodified, from CoinGecko's Brand Kit), linked to the CoinGecko API page, following CoinGecko's attribution guide: on the page, in the gecko scene's corner, and on every card, since cards travel alone; "Built with" links "Data powered by CoinGecko API". Those are the page's two credits (atomiquest, 8 Dec); How we count names CoinGecko as the source in words. Made-up sample data carries none. SHED is an independent hackathon entry, not made, endorsed or sponsored by CoinGecko.

"Still trading", "dropped off", "too young to tell", "never had a day with $5,000 traded" and warning signs are SHED's labels, worked out from CoinGecko data and SHED's own reads on Solana. They are not CoinGecko's.

SHED describes what happened to launches. It doesn't tell anyone to buy, sell or hold anything.
