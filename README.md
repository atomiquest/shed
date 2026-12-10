<h1><img src="assets/shed-wordmark-on-bark.svg" alt="SHED" width="480"></h1>

**The long tail doesn't last long.**

SHED draws Solana's launchpad tokens as a gecko clinging to a tree. Each scale is one Solana launch. It climbs the gecko's back while the token trades and falls into the tail when it stops. Launch lists drop dead tokens after about a week; SHED follows each launch from its first days, so the dead stay counted. Launchpads make new tokens all day, and most soon stop trading.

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

- **Top bar.** Links to the sections ("What SHED found", "Survival", "How we count", "Built with"), "Code on GitHub" and "Check a wallet or token".
- **The first screen.** The headline and what it means; the numbers block (launches followed, then dropped off, about to stop, too young to tell and still trading, with "See which" for the tokens still trading) and the period picker; under both, **Play** and the timeline. The playback runs once by itself (with reduced motion the page opens at its end); drag the timeline to rewind.
- **The scene.** Each scale climbs the gecko's back while its token trades, turns pale shortly before it stops, then falls into the tail. Every token still trading is one red mark, and every token on a gecko wears the same shape (spots on SHED's gecko; chevrons or bars on some skins). The marks alternate sides down the back, each at its own height, scattered like a day gecko's spots and never mirrored. A mark grows with the time its token has traded: one scale at first, a small mark from 6 hours, a medium one from a day, the full mark from a week. A launch under a day old that hasn't reached the trading bar yet is a plain scale of slightly darker skin, "too young to tell", and never falls before it is a day old. The tail is banded by the day each token dropped off. A tail end full of the dead breaks off into a pile at the foot of the tree, and once an end is older than the few the ground keeps, a line of ants carries it off whole (every count still includes it). At the end, "Share this gecko" makes the gecko card. Pick the last day or week, and 2 weeks once the data covers 14 days (about 10 Dec). What each mark means, and which carry no data: [Reading the gecko](docs/METHOD.md#reading-the-gecko-what-carries-data-and-what-doesnt).
- **Zoom.** "+" and "−" at the scene's corner, up to 4× and back down to 1×; drag to pan, double-click or double-tap to zoom on a spot. With the pointer resting on the scene, the mouse wheel zooms at the pointer; a scroll already moving the page stays the page's. Ctrl or ⌘ with the wheel, and a trackpad pinch, always zoom. A "Scroll to zoom" hint shows once. Phones use the buttons and double-tap.
- **Today's gecko.** The classic giant day gecko on a first visit, then a different common skin on every visit after, named in the scene's description for screen readers; a visitor keeps the gecko they get, and a reload brings another. The shape of the marks follows the skin, and no count or word changes. `?gecko=classic` always shows the classic. The skin and the shape of the marks are decoration and carry no data.
- **What SHED found.** Four findings, only what the page doesn't say elsewhere: liquidity at the 24-hour mark (first, SHED's own: trading alone isn't proof of life), the same launches under a looser rule, the October week of Pump.fun launches 30 days later, and all of Pump.fun since 1 Nov.
- **Survival by launchpad.** Counts first. A small gecko for each of the five launchpads, drawn from its launches alone, ranked by its big figure: how many of one late-October week's launches still had $5,000 a day of trading a week later, estimated from a random sample listed from Solana (Bonk.fun's week counted whole) and judged by trading alone (all five passed the calibration against launches followed from birth, 2 and 8 Dec). Under the geckos, a line on which launchpad lasted longer per launch that week, and one on the launches SHED follows by its stricter rule. Tap a gecko, and the main scene becomes that launchpad's own, drawn from the launches SHED follows there, and plays from the beginning ("Back to every launch" under the scene undoes it; `?lp=pumpfun`, `bonkfun`, `stonkfun`, `launchlab` or `meteora` links straight to it, and "Share this gecko" then shares that launchpad's card). Their colours come from each launchpad's own site or token image, never a logo, and carry no data and no endorsement. The October table, "That week in detail" (1-, 7- and 30-day survival with 95% ranges), and the strict-rule figures per launchpad are in How we count's "Survival by launchpad" fold.
- **How we count.** "In short" first: three plain lines on the rule, the fair sample and what SHED doesn't claim. Then every rule and caveat once, in six folds, closed on load: "Why a gecko", "Still trading", "Which launches", "Survival by launchpad", "Warning signs" and "Your wallet and the data". Then a link to the full method, `docs/METHOD.md`.
- **Built with.** The CoinGecko endpoints, the Solana reads, the code.
- **The wallet check, or any token.** Connect a wallet, or paste a wallet's or a token's address in the same box; SHED tells which on Solana and says what it found. A wallet: the gecko becomes that wallet's, with what's still trading, what stopped and the SOL left in rent deposits. A token: its card, judged live by SHED's rule (still trading, dropped off, too young to tell, or liquidity unknown), with its launchpad and launch date, or "not a launchpad launch SHED covers" (a Pump.fun launch, or a Raydium LaunchLab launch quoted in SOL, whose curve CoinGecko doesn't list is found from its mint on Solana; a LaunchLab launch quoted in another token still isn't), its warning signs if it trades now, and the time of the check; one line under it counts what became of the launches SHED followed on the same launchpad in the period shown. A launch SHED follows also gets a ring round its scale on the gecko. `?t=<address>` opens a token's card: from the data when SHED follows it, otherwise by a live check. [The token check](docs/METHOD.md#the-token-check).
- **The cards.** Token, wallet and gecko cards can be shared on X or saved as pictures, each with the attribution. The gecko and token cards draw the gecko on screen, and a token's card shows its own mark in the shape the gecko on screen wears. The wallet card shows no address.

## The method in brief

The whole method, every caveat and every count: [docs/METHOD.md](docs/METHOD.md).

- **Still trading** (SHED's label): a pool holds at least $5,000, read on Solana by SHED, and at least $5,000 traded in the last 24 hours. A failed read never counts as a pass. A launch under a day old whose trading hasn't reached the bar yet is "too young to tell", too early to judge by this rule: counted apart from "dropped off" everywhere, in wallets too, and judged once it is a day old. A launch that fails on liquidity drops off at any age.
- **Fair survival.** CoinGecko's launch listings drop dead pools after about a week, so survival figures use only launches followed from birth (since 1 Dec) or under a week old when first sampled. 30-day figures can't start before 31 Dec.
- **Warning signs.** Four plain facts, never a score; one is the authority sign, and it now comes from the chain. SHED reads each token's mint account on Solana (`lib/onchain-mint.js`) for its mint and freeze authority, in place of CoinGecko's fields, which stand in only where the read fails. Token-2022 settings that let someone tax, block or take transfers count toward the same sign: a transfer fee while someone other than the launchpad holds its fee authority, a transfer hook, a permanent delegate, accounts frozen by default, pausable. A fee no one can change, or one whose setting the launchpad itself holds (traced on Solana, `lib/launchpad-accounts.js`), is a plain fact, not a sign, told in docs/METHOD.md, "The four warning signs"; a fee anyone else can raise stays a sign. Wording: the page's "Warning signs" fold; [details](docs/METHOD.md#warning-signs).
- **The warning-sign recheck.** The census of 4 Dec counted the Pump.fun launches still trading that day. A hand-run workflow (`census-recheck.yml`), not before 11 Dec, 21:41 UTC, judges them again by the same rule, with signs and without; the page shows one line whatever it finds. Not run yet ([details](docs/METHOD.md#do-the-signs-tell-who-lasts-the-recheck)).

## Screenshots

From the live site, the 8 Dec 2026, 22:33 UTC snapshot, the classic gecko (`node scripts/capture.mjs`).

![The first screen at the end of the playback, 1,440 px wide: the tagline, the counts for last week (launches followed, dropped off, too young to tell, still trading) on the left; the gecko with red marks on its back, its pale tail, dropped tail ends and the GeckoTerminal lockup on the right](docs/screenshots/end-1440.png)

*The end of the playback, 1,440 px wide.*

![A tail end full of dead tokens breaking off and falling to the foot of the tree, in the "Last day" playback](docs/screenshots/tail-end.gif)

*A tail end breaks off ("Last day", 4 seconds).*

![A token card for a launch that dropped off, with its 4-hour volume chart and the GeckoTerminal lockup](docs/screenshots/token-card.png)

*A token card, as "Save image" gives it.*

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
