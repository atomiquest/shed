<h1><img src="assets/shed-wordmark-on-bark.svg" alt="SHED" width="480"></h1>

**The long tail doesn't last long.**

SHED draws Solana's launchpad tokens as a gecko clinging to a tree. Each scale is one Solana launch. It climbs the gecko's back while the token trades and falls into the tail when it stops. Launch lists drop dead tokens after about a week; SHED follows each launch from its first days, so the dead stay counted. Launchpads make new tokens all day, and most soon stop trading.

Live: https://shedgecko.app (shedgecko.vercel.app still serves the same site)

Demo video (up to 3 minutes): [to add]

Built for the Long Tail hackathon by CoinGecko API and Superteam (Analytics, Data & Media track), from 1 December 2026 onwards.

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

**Tests.** `npm test` runs four offline checks, no key needed: which pools are a token's own market, the census recheck against a stand-in for CoinGecko and Solana, the token check against stand-ins, and a pin of the gecko that 20 made-up addresses get (a wallet's gecko must never change). The gecko pin opens the page in Chromium, so it needs Playwright: `npm i -D playwright && npx playwright install chromium` first.

**Solana RPC.** `SOLANA_RPC_URL` is optional: any Solana RPC works, and empty means the public mainnet RPC. It can hold a key, so treat it like the CoinGecko key. The October sample's script needs a Helius URL ([details](docs/METHOD.md#running-it-the-details)).

Without `data/snapshot.json` the page runs on made-up sample data, labelled as sample. Hosting and the data refresh: [How it is deployed](docs/METHOD.md#how-it-is-deployed).

## What SHED follows

SHED can't follow every launch, so it follows a sample: up to 6 launches an hour on each of five launchpads (2 until 4 Dec), never picked by how they did. From 3 Dec each is picked at a random time in its hour, and the hours then still under 6 days old were drawn again the same way, so most followed launches were picked so; the rest were picked as the newest of their hour, mostly late in it. Only random-time picks count toward day-one figures, and the earliest hours hold fewer. How we count, "Which launches", gives the count.

In a random sample of 1,000 Pump.fun launches from 25 to 31 Oct, listed from Solana so the dead are in it, 7 were still trading a day after launch, judged by trading alone. The page never gives one rate for all launchpads together.

Why a gecko: a gecko can drop its tail to escape, and grows it back ([the biology](docs/research/tail-anatomy.md)).

## The page

- **Top bar.** Links to the sections ("What SHED found", "Survival", "How we count", "Built with"), "Code on GitHub" and "Check a wallet or token".
- **The scene.** Each scale climbs the gecko's back while its token trades, turns pale shortly before it stops, then falls into the tail. Every token still trading is one red mark, and every token on a gecko wears the same shape (spots on SHED's gecko; chevrons or bars on some skins). The marks alternate sides down the back, each at its own height, scattered like a day gecko's spots and never mirrored. A mark grows with the time its token has traded: one scale at first, a small mark from 6 hours, a medium one from a day, the full mark from a week. A launch under a day old that hasn't reached the trading bar yet is a plain scale of slightly darker skin, "too young to tell", and never falls before it is a day old. The tail is banded by the day each token dropped off. A tail end full of the dead breaks off into a pile at the foot of the tree, and once an end is older than the few the ground keeps, a line of ants carries it off whole (the count by the pile still counts it). Pick the last day or week, and 2 weeks once the data covers 14 days (about 10 Dec). What each mark means, and which carry no data: [Reading the gecko](docs/METHOD.md#reading-the-gecko-what-carries-data-and-what-doesnt).
- **Zoom.** "+" and "−" at the scene's corner, up to 4× and back down to 1×; drag to pan, double-click or double-tap to zoom on a spot. With the pointer resting on the scene, the mouse wheel zooms at the pointer; a scroll already moving the page stays the page's. Ctrl or ⌘ with the wheel, and a trackpad pinch, always zoom. A "Scroll to zoom" hint shows once. Phones use the buttons and double-tap.
- **Today's gecko.** The classic giant day gecko on a first visit, then a different common skin on every visit after, named in the scene's description for screen readers; a visitor keeps the gecko they get, and a reload brings another. The shape of the marks follows the skin, and no count or word changes. `?gecko=classic` always shows the classic. The skin and the shape of the marks are decoration and carry no data.
- **What SHED found.** Four findings, only what the page doesn't say elsewhere: liquidity at the 24-hour mark (first, SHED's own), all of Pump.fun since 1 Nov, a looser rule, and the October week.
- **Survival by launchpad.** Two tabs. The first, "Since 26 Nov", covers every launch followed since the fair set begins. Above the rows, a small gecko for each launchpad, drawn from that launchpad's launches alone with its counts under it (every launch it followed in the row's window; the row counts those a day old and picked at a random time in their hour), whole and on its own; tap one ("Since 26 Nov, each launchpad as its own gecko. Tap one to watch it shed."), or its row, and the main scene turns into that launchpad's own gecko: its colours, drawn from its launches alone, with every scale, mark and count the main gecko shows, at the same moment of the playback ("Back to every launch" under the scene, or the same gecko again, brings back the visit's gecko). The address keeps it (`?lp=pumpfun`, `bonkfun`, `stonkfun`, `launchlab` or `meteora`), so a link opens straight to it, and "Share this gecko" then shares that launchpad's gecko card. Their colours are taken from each launchpad's own site or token image, never a logo, and are decoration only: they carry no data and imply no endorsement. "Since 26 Nov": each launchpad's share still trading a day after launch (a week, once each has 100 launches a week old), with its count (for example "2–3 of 1,156") and its 95% range ("likely under 0.8%"); the line under the rows says whether one launchpad clearly beats another. "October, a month later": 1-, 7- and 30-day survival from one past week, listed from Solana, with its own such line, judged by trading alone.
- **How we count.** "In short" first: three plain lines on the rule, the fair sample and what SHED doesn't claim. Then every rule and caveat once, in folds. "The data" links the four files the page reads (`data/snapshot.json`, `data/census.json`, `data/sample-30day-summary.json`, `data/coverage.json`) and this repo, and carries the credit "On-chain data powered by GeckoTerminal".
- **Built with.** The CoinGecko endpoints, the Solana reads, the code.
- **The wallet check, or any token.** Connect a wallet, or paste a wallet's or a token's address in the same box; SHED tells which on Solana and says what it found. A wallet: the gecko becomes that wallet's, with what's still trading, what stopped and the SOL left in rent deposits. A token: its card, judged live by SHED's rule (still trading, dropped off, too young to tell, or liquidity unknown), with its launchpad and launch date, or "not a launchpad launch SHED covers", its warning signs if it trades now, and the time of the check; one line under it counts what became of the launches SHED followed on the same launchpad in the period shown. A launch SHED follows also gets a ring round its scale on the gecko. `?t=<address>` opens a token's card: from the data when SHED follows it, otherwise by a live check. [The token check](docs/METHOD.md#the-token-check).
- **The cards.** Token, wallet and gecko cards can be shared on X or saved as pictures, each with the attribution. The gecko and token cards draw the gecko on screen, and a token's card shows its own mark in the shape the gecko on screen wears. The wallet card shows no address.

## The method in brief

The whole method, every caveat and every count: [docs/METHOD.md](docs/METHOD.md).

- **Still trading** (SHED's label): a pool holds at least $5,000, read on Solana by SHED, and at least $5,000 traded in the last 24 hours. A failed read never counts as a pass. A launch under a day old whose trading hasn't reached the bar yet is "too young to tell", too early to judge by this rule: counted apart from "dropped off" everywhere, in wallets too, and judged once it is a day old. A launch that fails on liquidity drops off at any age.
- **Fair survival.** CoinGecko's launch listings drop dead pools after about a week, so survival figures use only launches followed from birth (since 1 Dec) or under a week old when first sampled. 30-day figures can't start before 31 Dec.
- **Warning signs.** Four plain facts, never a score; one is the authority sign, and it now comes from the chain. SHED reads each token's mint account on Solana (`lib/onchain-mint.js`) for its mint and freeze authority, in place of CoinGecko's fields, which stand in only where the read fails. Token-2022 settings that let someone tax, block or take transfers count toward the same sign: a transfer fee while someone other than the launchpad holds its fee authority, a transfer hook, a permanent delegate, accounts frozen by default, pausable. A fee no one can change, or one whose setting the launchpad itself holds (traced on Solana, `lib/launchpad-accounts.js`), is told in docs/METHOD.md, "The four warning signs" (until 8 Dec in How we count on the page; under the launchpad that holds the setting, or as a fee no one can change), as a plain fact, not a sign, and not on the token's card; on Raydium LaunchLab's curve, only when the launch's platform config names one of those accounts. A fee anyone else can raise stays a sign. Wording: the page's "Warning signs" fold; [details](docs/METHOD.md#warning-signs).
- **The warning-sign recheck.** The census of 4 Dec found 280 Pump.fun launches still trading. A hand-run workflow (`census-recheck.yml`), not before 11 Dec, 21:41 UTC, judges them again by the same rule, with signs and without; the page shows one line whatever it finds. Not run yet ([details](docs/METHOD.md#do-the-signs-tell-who-lasts-the-recheck)).

## Screenshots

**Placeholders: retake after the final look.** From the 5 Dec 2026, 07:42 UTC snapshot (`node scripts/screenshots.mjs`, reduced motion); the page has changed since (no pairs of marks, fresh skin, launchpad geckos or zoom buttons in these). The script now loads the page with `?gecko=classic`, so retakes show the classic gecko. The GIF and the video clip come after the final look too.

![The end of the playback at 1,440 px wide: the closing sentence and the wallet check on the left; the gecko, its pale tail, dropped tail ends and the GeckoTerminal lockup on the right](docs/screenshots/end-1440.png)

*The end of the playback, 1,440 px wide.*

![The "What SHED found" section on 5 Dec: four findings, two by two](docs/screenshots/findings-1440.png)

*"What SHED found" on 5 Dec (placeholder; the section has changed since).*

![A token card for a launch that dropped off, with its 4-hour volume chart and the GeckoTerminal lockup](docs/screenshots/token-card.png)

*A token card, as "Save image" gives it.*

![The sample wallet's card: its gecko, its name, its counts and "Sample data, not real figures"](docs/screenshots/sample-wallet.png)

*The sample wallet's card. Its tokens are made up, and the card says so.*

## How CoinGecko API is used

Every figure on the page is computed in code from the CoinGecko API (the Pro API, mostly its onchain endpoints) or SHED's own reads on Solana. Nothing is typed by hand.

| What it feeds | Endpoint |
|---|---|
| Sampling launches on each launchpad, hour by hour | `/onchain/pools/megafilter`; `/onchain/networks/solana/dexes` confirms each launchpad's id |
| Where each token trades now: main pool (its own pool with the most liquidity: a pool where CoinGecko names it as the quote of another token is that token's market and counts for nothing, docs/METHOD.md "Its own market"), liquidity, 24-hour volume, logo | `/onchain/networks/solana/tokens/multi/{addresses}?include=top_pools` |
| When trading stopped, from 4-hour candles | `/onchain/networks/solana/tokens/{address}/ohlcv/hour?aggregate=4`, `/onchain/networks/solana/tokens/{address}/pools`, `/onchain/networks/solana/pools/{address}/ohlcv/hour` |
| Prices for the pools SHED reads on Solana | `/onchain/simple/networks/solana/token_price/{addresses}` |
| Prices at a launch's 24-hour mark | `/coins/{id}/market_chart/range` (SOL, USDC, USDT); hourly token candles for other quote tokens |
| Warning signs: holder count (mint and freeze authority only where SHED's read of the mint account on Solana fails) | `/onchain/networks/solana/tokens/{address}/info` |
| The October sample, judged by mint address | `tokens/multi` (with `include_inactive_source=true`), `/onchain/networks/solana/pools/multi/{addresses}`, the candle endpoints |
| A wallet's tokens (addresses only, never a profit figure) and trades | `/onchain/wallets/{address}/pnl`, `/onchain/networks/solana/wallets/{address}/trades`, the token endpoints above |
| The SOL in a wallet's stopped token accounts, in dollars | `/simple/price` |
| Checking one token (a token's address in "Check a wallet or token"): its own pools, launchpad and launch date, rule B, and its warning signs if it trades now. Usually 3 to 7 calls a check, at most 11 | `tokens/multi/{address}?include=top_pools`, `/onchain/networks/solana/tokens/{address}/pools`, its 4-hour candles (token, and up to 4 pools), `token_price` when it is at the trading bar, `/onchain/networks/solana/tokens/{address}/info` when it trades now |

Each call, with its parameters, counts and limits: [CoinGecko API calls in full](docs/METHOD.md#coingecko-api-calls-in-full).

## How Solana is used

The hosted site and the data jobs read Solana through Helius's RPC (free plan).

- **Launch lists.** The October sample lists one past week's launches from their creation transactions on Solana mainnet (`getSignaturesForAddress`, `getTransaction`, Helius's `getTransactionsForAddress`), so the dead are in it. The Pump.fun finding's launch count is an estimate from the same transactions: every signature is listed, and a sample of 1,000 is read in full.
- **Pool reserves.** For every token at the trading bar, SHED reads its pools (`getMultipleAccounts`), each account checked against its layout. That reading is the liquidity the rule uses.
- **Pools at a launch's 24-hour mark,** rebuilt from the last transactions before the mark.
- **Mint accounts** (`getMultipleAccounts`, parsed) for every token trading now, for the authority sign above.
- **Token or wallet.** An address pasted in "Check a wallet or token" is read on Solana first (`getAccountInfo`, parsed): a mint account of the SPL Token or Token-2022 program is a token, checked on its own by SHED's rule; anything else is a wallet. [The token check](docs/METHOD.md#the-token-check).
- **Wallet connect.** Any Solana wallet in the browser, or a pasted address. SHED asks only for the public address, never for a signature. "or try a sample wallet" shows a made-up one; "a token" beside it checks a real token live with no address to hand, picked in code from the snapshot (the oldest launch SHED follows in the period on screen that was still trading at the last update, so the scene keeps its period).
- **Token accounts.** `getTokenAccountsByOwner` gives a wallet's tokens and the SOL held as rent deposits by tokens that stopped trading. SHED only reports it.

In full: [Solana reads in full](docs/METHOD.md#solana-reads-in-full).

## Attribution

Onchain data is credited as "On-chain data powered by" with the official GeckoTerminal lockup (`assets/GT-Lockup-1.svg`, unmodified, from CoinGecko's Brand Kit), linked to the CoinGecko API page, following CoinGecko's attribution guide: once on the page, under the gecko scene, and on every card, since cards travel alone. "What SHED found", both survival tabs and the wallet facts carry a one-line text credit, "Source: GeckoTerminal", with the same link; How we count credits it inside its "The data" fold ("On-chain data powered by GeckoTerminal", the same link), and "Built with" links "Data powered by CoinGecko API". Made-up sample data carries none. SHED is an independent hackathon entry, not made, endorsed or sponsored by CoinGecko.

"Still trading", "dropped off", "too young to tell", "never had a day with $5,000 traded" and warning signs are SHED's labels, worked out from CoinGecko data and SHED's own reads on Solana. They are not CoinGecko's.

SHED describes what happened to launches. It doesn't tell anyone to buy, sell or hold anything.
