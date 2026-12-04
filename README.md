<h1><img src="assets/shed-wordmark-on-bark.svg" alt="SHED" width="480"></h1>

**Trending pages show the winners. Here is the rest.**

Solana launchpads make new tokens all day (one day's count is under "Which launchpads"). Trending pages, screenshots and friends show the ones that took off, so nobody sees what usually happens: most launches soon stop trading. SHED follows launches from their first days and shows what became of each one, the dead included.

Solana's long tail, drawn as a gecko.

Live: https://shedgecko.vercel.app

A gecko clings head-up to a tree. Each scale on it is a Solana launchpad token that SHED has followed since its first days. A new launch appears at the hips. While the token keeps trading, its scale climbs the back: the longer it lasts, the higher it sits, on a log scale with faint labelled bands for 1 hour, 6 hours and 1 day (1 week and 1 month once the launches are that old). Shortly before a token stops trading, its scale turns pale and loosens. When it stops, the scale falls into the end of the tail. When that end is full of the dead, it breaks off, drops to the foot of the tree and grows back. Press play and every launch SHED has followed plays back; at the end, the few still trading sit on the back and the dropped tail ends lie in a pile.

Most launches go quickly. In a random sample of 1,000 Pump.fun launches from 25 to 31 Oct, 7 were still trading a day after launch (SHED's rule, below; "A month later" on the page).

Built for the Long Tail hackathon by CoinGecko API and Superteam (Analytics, Data & Media track).

## Who it's for

Four people, each with a question.

- **Someone about to buy a new launch:** "What are the real odds this still trades tomorrow?" "Survival by launchpad" gives, for each launchpad, the share of its recent launches that were still trading a day after launch (a week after, once the page has enough week-old launches), with the sample size and a 95% range. The period picker replays the last day or the last week, and the closing sentence counts how many of those launches dropped off. The page computes every figure from `data/snapshot.json`. They say what happened to launches like it, not what this one will do.
- **Someone looking at a survivor:** "Is it really alive?" A token can pass the bars and still look odd. SHED notes warning signs from CoinGecko's data, such as far more trading in a day than its pool holds, or a great many trades from very few wallets. The scale wears a dark edge and the card states each fact in plain words. A warning sign is a fact, not a verdict (see "Warning signs" below).
- **Someone with a wallet:** "How did my picks do against everyone's?" Connect a wallet or paste any address. The gecko becomes that wallet's, and the page sets its tokens beside the launches SHED follows on the same launchpads, under the same rule (see "Check a wallet" below for when the comparison is shown).
- **People who explain crypto:** "How do I show this in one picture?" The gecko at the end of the playback is the picture. A token, a wallet and the whole gecko each have a card to share, with the figures, the data's time and the attribution on it.

"Still trading", "dropped off" and warning signs are SHED's labels, worked out from CoinGecko data. They are not CoinGecko's.

## What you can do

- **Watch the launches play back.** Play, pause or replay, or drag the timeline to any day. Above the timeline, deep red bars count the launches still trading, by launch day; for a wallet, they are its tokens by launch day, with the ones still trading in front. The playback runs slowly through the first day, then faster, and says how fast.
- **Pick the period.** By the timeline: the last day, the last week (the default) or 2 weeks, offered only once SHED has followed launches that long (2 weeks from about 10 Dec; until 3 Dec 18:17 UTC, the whole window since 26 Nov instead of a week). Picking one replays just the launches made in it, with the age bands topping out at its length; the closing sentence, the scene's counts and "Share this gecko" count only those launches and say so ("Last week: of … launched, … dropped off"). The link carries it (`?p=1d`, `7d` or `14d`). The launchpad rows, "A month later" and How we count keep the whole window.
- **Look at one token.** Point at a scale for its ticker, launchpad and whether it is still trading. Click or tap it, or press "Open a random token", for its card: the launchpad and launch date, its peak 4-hour volume, how long it lasted and a short reason it stopped ("Never really traded", "Stalled on the bonding curve", "Price fell over 95%", "Trading dried up", or liquidity under the bar), its liquidity and trading in the last 24 hours, a chart of its 4-hour volume, and how many launches in the data share its ticker. The contract address can be copied, and a link opens the token on CoinGecko (its coin page if it has one, otherwise its main pool on GeckoTerminal).
- **Share a token.** "Share on X" posts the card's sentence with a link to `?t=<mint>`, which opens the same card for whoever clicks. "Copy image" (on phones, "Share image") and "Save image" give the 1,200 × 630 card as a picture, logo and attribution included. Tokens from a wallet that aren't in the main scene, and sample data, share the plain page link. The page's own link preview is a still of the plain green gecko with the wordmark (`assets/og-image.png`): no figures, so it never goes out of date.
- **Share the gecko.** "Share this gecko", under the closing sentence once the playback ends, gives a 1,200 × 630 card for all of Solana: the gecko, the closing sentence, October's 1-, 7- and 30-day figures, the snapshot time and the attribution, shared like a token card.
- **Compare launchpads.** "Survival by launchpad" lists each launchpad with the share of its launches still trading one day after launch, counting only launches sampled at a random time in their hour (see "Following launches from birth"). Week-one figures replace them once every launchpad has 100 launches at least a week old, so no row rests on a handful (with the launches sampled so far, Bonk.fun is last to get there, at the first data refresh after 9 Dec 03:00 UTC; the page computes and states the date), and 30-day figures with the first refresh after 31 Dec 21:49 UTC, 30 days after SHED started following launches from birth; only launches followed from birth count toward them. Each row shows how many launches were sampled and judged and a small survival curve. Rows run from the launchpad with the most new pools on CoinGecko in one day (`data/coverage.json`) to the fewest, never by survival, and while every pair of 95% ranges overlaps and no two rows differ at the 5% level (Fisher's exact test), a line under them says that no launchpad's launches clearly last longer. Click a row to light up that launchpad's scales on the gecko. There is no figure for all launchpads together (see "Same number an hour" below).
- **See what happened a month later.** 1-, 7- and 30-day survival for each launchpad from a random sample of one past week's launches (25 to 31 Oct), listed from Solana itself so the dead ones are in it too. Each figure has its sample size and 95% range. Pump.fun, Raydium LaunchLab and Meteora DBC are shown plainly; Bonk.fun and StonkFun carry a note until their method check against launches followed from birth is run.
- **Check a wallet.** Connect a Solana wallet or paste any address. The gecko becomes that wallet's: its launchpad tokens are the scales, and the gecko wears a pattern of its own, seeded by the address and named in plain words (for example "Banded moss gecko"; about 1 wallet in 50 gets a rare one). Under the form:
  - what's still trading and what stopped, each ticker opening its card;
  - how many token accounts the stopped tokens still occupy, and the SOL held in them as rent deposits, with its dollar value at CoinGecko's SOL price;
  - the wallet against the launches SHED follows on the same launchpads, under the same rule: the share of its tokens that ever had a day with $5,000 traded, and the share still trading a day after launch. It is shown once at least 5 of the wallet's tokens launched since the earliest launch SHED follows, and is SHED's comparison, not a CoinGecko figure;
  - "Show the wallet card": the wallet's gecko with its name and counts, to share on X, copy or save like a token card.
- **Read how it's counted.** "How we count", at the foot of the page, has the method behind every figure and the CoinGecko endpoints it comes from.

SHED describes what happened to launches. It doesn't tell anyone to buy, sell or hold anything.

## Screenshots

All four come from the same data snapshot (3 Dec 2026, 12:42 UTC); `node scripts/screenshots.mjs` takes them again from the current one.

![The end of the playback at 1,440 px: the gecko with its still-trading scales on the back, the full tails at the foot of the tree, and the closing sentence](docs/screenshots/end-1440.png)

*The end of the playback at 1,440 px wide.*

<img src="docs/screenshots/phone-390.png" alt="The page on a 390 px phone: the lede, the closing sentence and the gecko" width="390">

*The same moment on a 390 px phone.*

![A token card: a launch that dropped off, its launchpad and launch date, its peak 4-hour volume and its volume from launch to drop-off](docs/screenshots/token-card.png)

*A token card, as "Save image" gives it: the dropped-off launch with the highest peak volume among those with at least four 4-hour candles.*

![The sample wallet's card: a named gecko and its token counts](docs/screenshots/sample-wallet.png)

*The sample wallet's card. Its tokens are made up; the card says "sample" and "Sample data, not real figures".*

## Run it locally

Requirements: Node 18 or later, and a CoinGecko API key on the Analyst plan or above (the onchain megafilter endpoint needs it).

```bash
git clone https://github.com/atomiquest/shed
cd shed
cp .env.example .env          # then put your key in .env, and nowhere else
python3 -m http.server 8000   # or any static server: the repo carries the latest data, so this works without a key
node scripts/fetch-snapshot.mjs --limit 40   # quick test run, about 50 to 100 API calls; writes a small data/snapshot.json and leaves data/registry.json as it is
node scripts/fetch-snapshot.mjs              # full run: a few hundred API calls, growing with the launches followed, and more after a rule change
```

Open http://localhost:8000. After a quick test run, `git checkout data/snapshot.json` brings back the full data. Without `data/snapshot.json` the page runs on clearly labelled sample data.

Wallet lookups and token logos need the `api/` functions, so run `npx vercel dev` instead of a plain static server to try them locally. `SOLANA_RPC_URL` in `.env` is optional: set it to your own Solana RPC, or leave it empty to use the public mainnet RPC. The wallet lookup and the data script both use it (the script reads pool reserves with it, a handful of calls a run). Some RPC URLs hold a key; treat it like the CoinGecko key.

## How it is deployed

- **Site and functions on Vercel.** `index.html` is served as a static page. `api/wallet.js` (the wallet lookup, allowed up to 30 seconds in `vercel.json`), `api/logo.js` (token logos for the card), `api/info.js` (a read-only lookup of what CoinGecko says about one token; the page no longer calls it) and `api/refresh.js` (the data refresh's backup trigger, below) run as serverless functions. `COINGECKO_API_KEY` and `SOLANA_RPC_URL` (Helius) are set as environment variables, and `GITHUB_DISPATCH_TOKEN` for the backup trigger.
- **Data refresh on GitHub Actions.** `.github/workflows/refresh-data.yml` runs when the fetch script changes or by hand. Its schedule asks GitHub for a run every 6 hours, but GitHub's scheduler rarely starts one on this repository (one scheduled run from 1 to 4 Dec, about 12 hours late), so a backup asks for the run instead: Vercel's cron calls `api/refresh.js` at four fixed hours a day (`vercel.json`), and that function starts the workflow on `main` if none has started in the last 5 hours. The backup needs `GITHUB_DISPATCH_TOKEN` on Vercel (a fine-grained GitHub token for this repository with "Actions: Read and write" only); without it the function does nothing and the data refreshes on a push or a manual run. The data's time is printed on the page under the timeline. The workflow uses the key stored as the repository secret `COINGECKO_API_KEY`, and `SOLANA_RPC_URL` for the pool reserves it reads on Solana (the public mainnet RPC when that secret is empty), and commits the new `data/snapshot.json` and `data/registry.json`. Vercel redeploys on each commit.
- **The 30-day sample on GitHub Actions.** `.github/workflows/sample-30day.yml` runs `scripts/sample-30day.mjs` by hand or when the script changes, with the secrets `COINGECKO_API_KEY` and `SOLANA_RPC_URL`.

No key ever reaches the browser, and no script prints one.

## How CoinGecko API is used

Every figure on the page is computed in code from the CoinGecko API (the Pro API, mostly its onchain endpoints), apart from what Solana RPC gives (the October launch list behind "A month later", a wallet's token accounts, and the pool reserves SHED reads itself where CoinGecko reports almost no liquidity; see "How Solana is used"). Three parts of SHED call CoinGecko.

**The data job** (`scripts/fetch-snapshot.mjs`, on each data refresh):

| Step | Endpoint | What it gives SHED |
|---|---|---|
| Check launchpads | `/onchain/networks/solana/dexes` | Confirms each launchpad's DEX id exists before sampling it |
| Sample launches | `/onchain/pools/megafilter` with `networks=solana`, `dexes=<launchpad>`, `sort=pool_created_at_desc`, `include=base_token` and a pool-age window: the whole hour, then, on a busy launchpad, from the hour's start to a random time in it | Up to 2 launches an hour on each launchpad (Pump.fun, Bonk.fun, StonkFun, Raydium LaunchLab, Meteora DBC), for every UTC hour since SHED started following them. Since 3 Dec each is picked at a seeded random time in its half of the hour: the launch made last before that time, or a random pick when one page of 20 holds the whole hour. Before that, SHED took the newest launches of each hour. Boop.fun is asked too, but listed no pools in the first 151 hours sampled (to 2 Dec), so it has no row on the page |
| Find where each token trades now | `/onchain/networks/solana/tokens/multi/{addresses}?include=top_pools`, 30 tokens a call | Each token's main pool and its liquidity today, including the DEX pool a token moved to after leaving its bonding curve; its USD volume in the last 24 hours; its image and its CoinGecko coin id, for the card |
| Trading history | `/onchain/networks/solana/tokens/{address}/ohlcv/hour?aggregate=4`; `/onchain/networks/solana/tokens/{address}/pools` for the launch's list of pools; and `/onchain/networks/solana/pools/{address}/ohlcv/hour?aggregate=4` for each pool of a launch that has more than one | 4-hour candles from launch to now, used to find when trading stopped, when the scale turns pale and the token's peak. CoinGecko reads a token's chart from its most liquid pool and doesn't say which one, and where all of a launch's pools report about $0 of liquidity that pick changes from run to run. `tokens/multi` names only one pool per token, its top pool, so SHED asks CoinGecko for the token's own list of pools (up to 20). For a launch with more than one pool it reads each pool by its address (the launch pool and the pools read on earlier runs, always, then the main pool and the listed pools while the launch has fewer than 9) and adds every one that isn't the chart's own. `data/registry.json` remembers which pools were read and every later run reads them again, so a history can't lose a pool SHED has read once. Where a token's 24-hour volume still isn't backed by its candles, up to 3 more of its top pools are read |
| Price the pools read on Solana | `/onchain/simple/networks/solana/token_price/{addresses}`, one call a run | The US-dollar price of the quote tokens (SOL, or another token a pool is paired with) of the pools SHED reads on Solana itself, for tokens CoinGecko reports under $10 of liquidity (see "Liquidity read on Solana" below). A pool whose quote token gets no usable price is a failed read, never a guess |
| Warning signs | `/onchain/networks/solana/tokens/{address}/info`, one call for each token trading now, still trading or liquidity unknown (about 20 to 50 a run, never more than 150) | Its holder count (Beta in CoinGecko's docs) and whether a mint or freeze authority is still set. The same reply carries the GT Score (GeckoTerminal's trust score), which the snapshot records but no warning sign reads. Together with figures the run already has (24-hour volume against the main pool's liquidity, and the 24-hour trades, buyers and sellers of each pool CoinGecko lists for the token, from the list already read for its history), they decide which warning signs a token shows (see "Warning signs" below). A call that fails leaves its token marked not checked |

Calls are spaced to about 400 a minute, under the Analyst plan's 500. By the script's own estimate a run makes about 10 calls for each hour of launches sampled (1 to 3 per launchpad), 1 for every 30 launches followed, 2 for each launch whose history is read, its chart and its list of pools (quiet tokens that already stopped are reused from a recent snapshot), 1 more for each pool of such a launch when it has more than one (335 of the 1,508 launches in the 3 Dec 22:05 UTC snapshot had more than one pool, 305 of them on Meteora DBC; 99 had three) 1 for each token trading now, for its warning signs, and 1 a run for the prices of the quote tokens of the pools read on Solana (those reads are 2 to 6 Solana RPC calls a run, not CoinGecko calls): about 700 to 1,500 calls for 3,000 to 8,000 launches, and more on the first run after a rule change, when every history is read again. The 3 Dec 12:04 UTC run made 344 calls for 1,378 launches; the 12:17 run, which also sampled the backfill again at random times, made 1,801, 947 of them for that re-sample and the Bonk.fun and StonkFun backfill. The 21:26 run, which read every history again and each known pool by its address but not yet the lists of pools, made 2,146 for 1,498 launches. The 22:05 run, the first to read the lists of pools, read every history again and made 3,905 for 1,508 launches: 1,508 charts, 1,508 lists of pools, 793 pool reads. Two one-off checks in the same script used the megafilter, `tokens/multi`, `/onchain/networks/solana/tokens/{address}`, `/onchain/networks/solana/pools/{address}`, `/onchain/networks/solana/pools/multi/{addresses}` and the candle endpoints: the launchpad coverage count (`data/coverage.json`) and the dead-pool test (`data/deadpool-test.json`).

**The 30-day sample** (`scripts/sample-30day.mjs`, run once): the launches come from Solana (see "How Solana is used"); CoinGecko judges each one by its mint address.

| Endpoint | What it gives SHED |
|---|---|
| `/onchain/networks/solana/tokens/multi/{addresses}?include=top_pools`, then with `include_inactive_source=true` for the addresses it doesn't return | Whether CoinGecko knows the token, its main pool and liquidity, and its 24-hour volume |
| `/onchain/networks/solana/pools/multi/{addresses}` | Which launchpad CoinGecko files each launch pool under, to check SHED's own label |
| `/onchain/networks/solana/tokens/{address}/ohlcv/hour?aggregate=4`, with `/onchain/networks/solana/pools/{address}/ohlcv/hour` where the token has no chart | When trading stopped, under the same rule as the main snapshot |

The run made 10,250 CoinGecko calls (`data/sample-30day.json`).

**The wallet lookup** (`api/wallet.js`, once per wallet, cached 15 minutes, or 2 when some reads failed or ran out of time):

| Endpoint | What it gives SHED |
|---|---|
| `/onchain/wallets/{address}/pnl?networks=solana` | The tokens the wallet ever traded and how many. Only the addresses and the count are read, never a profit figure, and only when one page of 300 holds the whole list: the pages are sorted by profit, so a partial list would pick tokens by how they paid off |
| `/onchain/networks/solana/wallets/{address}/trades` | The wallet's recent trades: when it last traded each token, and which trades were on a launchpad pool. Up to 3 pages of 300 when the PnL list doesn't fit on one page |
| `/onchain/networks/solana/tokens/multi/{addresses}?include=top_pools` | Which of the wallet's tokens came from a launchpad, where each trades now, its liquidity and 24-hour volume (up to 300 tokens, 30 a call) |
| `/onchain/networks/solana/tokens/{address}/pools` | The launch time of a token that left its bonding curve, whose top pools no longer list its launch pool; and every pool of a token CoinGecko reports under $10 of liquidity, so SHED can read them on Solana |
| `/onchain/simple/networks/solana/token_price/{addresses}` | The US-dollar price of the quote tokens of the pools read on Solana, one call a lookup, only when such a read is made |
| `/onchain/networks/solana/tokens/{address}/ohlcv/hour?aggregate=4` (`/ohlcv/day` for a stopped token older than 1,000 four-hour candles, about 166 days, whose candles in reach never held the bar), with `/onchain/networks/solana/pools/{address}/ohlcv/hour` | When each token stopped trading, under the same rule as the scene |
| `/simple/price?ids=solana&vs_currencies=usd` | The dollar value of the SOL in the stopped tokens' accounts |

In the last wallet probe (3 Dec), six lookups made 2 to 50 CoinGecko calls each. A lookup checks at most the 40 newest launchpad tokens plus 20 older ones that may still be trading, so a big wallet answers in about 20 seconds. Whatever it couldn't cover is listed on the page under "Not complete".

**Token logos** (`api/logo.js`). The card draws the token's logo from the `image_url` that `tokens/multi` gives. CoinGecko's and GeckoTerminal's image hosts refuse cross-origin loading, and a logo drawn straight from them would stop the card from being saved or copied as a picture. So the page asks SHED's own `/api/logo`, which fetches the image and passes it on from the same origin. It fetches only https URLs on `assets.geckoterminal.com`, `coin-images.coingecko.com` and `assets.coingecko.com`, follows redirects only to those hosts, passes on only PNG, JPEG, WebP or GIF (told by the file's first bytes, never SVG) up to 2 MB, and gives up after 8 seconds. Vercel's edge cache keeps each logo for a day. A logo it can't get comes back as a blank pixel, not cached, and the card shows its plain scale. It uses no API key.

**`api/info.js`, a lookup the page no longer shows.** Until 3 Dec a token card showed CoinGecko's GT Score, mint and freeze authority and holder count under "CoinGecko's checks", read through this function from `/onchain/networks/solana/tokens/{address}/info`. The card was made lighter and the block went; the function stays as a read-only way to look up one token (Vercel's edge cache keeps each reply 10 minutes), and the data job reads the same endpoint for the warning signs below.

### Still trading

A token counts as still trading when its main pool (its pool with the most liquidity on CoinGecko) holds at least $5,000 and at least $5,000 of the token traded in the last 24 hours. The 24-hour figure is its volume across all its pools from `tokens/multi`, or the sum of its 4-hour candles where that figure is missing, fails the run's check, or stays more than 1.5 times what its candles show for the last 28 hours after its other pools' candles are added. The bars leave out tokens kept barely alive by tiny bot trades and pools with almost nothing in them. Otherwise it dropped off at the end of the last 4-hour candle that closed 24 hours with $5,000 of trading (one hour after launch if none did). Liquidity is known only as of each data refresh, so it decides who is still trading now, never when a drop-off happened: a token that fails only on liquidity is dated at the snapshot time while its 4-hour candles still hold a day's $5,000, and from its candles like the rest once they don't. So the day-one and week-one figures judge by trading and do not test liquidity at the 24-hour or 7-day mark. Where a launch has more than one pool, each pool's own candles are added, the same pools on every refresh, and a drop-off is never dated before the last data refresh that counted the token as still trading. Its scale turns pale from the end of its last 4-hour candle with at least $1,000 traded and at least 10% of its busiest candle. The wallet lookup uses the same bars on the same 4-hour candles, with daily candles only for tokens older than about 166 days whose 4-hour candles never held the bar.

**Liquidity read on Solana.** CoinGecko reports about $0 of liquidity for most of the pools a Meteora DBC launch moves to. In the 2 Dec 14:36 UTC run, 213 tokens failed only on liquidity; 151 of them (149 Meteora DBC, 2 Pump.fun) had a main pool reporting under $10 while trading a median $35,000 in 24 hours, and the token-wide `total_reserve_in_usd` was no help: under $10 for 145 of the 213, and CoinGecko defines it as only the token's own side of its pools (it was below the main pool's liquidity for 597 of 1,178 tokens in the 15:28 run), so SHED doesn't use it. From 2 to 4 Dec SHED therefore took a figure under $10 as "not a measurement", judged such a token by the trading bar alone and showed it apart as "trading, liquidity unknown".

On 4 Dec SHED read those pools on Solana itself, and CoinGecko's figure was right. The 04:59 UTC snapshot showed 24 tokens that way, all Meteora DBC launches that had left their curve, with $1,519,698 traded in 24 hours between them. Read eight times between 05:38 and 06:33 UTC, their largest pools held $0.00 to $9.25 (median $2.71) against a $5,000 bar; CoinGecko's own figures for them were $0 to $3; no reserve changed between the reads. Each pool had been funded for minutes after launch and then emptied: by a sample of each pool's transactions, all 24 were under the bar within 42 minutes of launch, and 15 never reached it. So since 4 Dec (atomiquest's decision) a near-zero figure counts as a measurement, and SHED measures it itself:

- **Which tokens.** On every data refresh, each token CoinGecko reports under $10 for (or not at all) that meets the trading bar. A token under the trading bar has dropped off whatever its pools hold, so it is not read. Where CoinGecko reports $10 or more, its figure is used as it is and not checked on Solana.
- **What is read.** Every pool known for the token (its launch pool, CoinGecko's main pool, the pools CoinGecko lists for it and the pools `data/registry.json` remembers), with Solana RPC `getMultipleAccounts`, 100 accounts a call: the pool accounts, then their vaults and the quote token's mint. `lib/onchain-liquidity.js` decodes Meteora DBC curves and Meteora DAMM v2, PumpSwap and Raydium CPMM pools. It uses no IDL: the layouts were found on 4 Dec from live accounts, and every read checks the account's owner program, its size and discriminator, the launch token's mint where the layout puts it, and that each vault is a token account of the expected mint held by the pool. A failed check is a failed read with a short reason, never a number.
- **The figure.** In a pool: twice the quote-side vault balance in US dollars, the quote token (SOL for all 24) priced by CoinGecko's `/onchain/simple/networks/solana/token_price/{addresses}`. CoinGecko's `reserve_in_usd` counts both sides of a pool, and in a constant-product pool the two sides are worth the same at the pool's own price, so twice the quote side is the same figure without pricing the launch token, which is all an emptied pool has left. On five pools where CoinGecko's figure was current (4 Dec 06:33 UTC: one PumpSwap, one DAMM v2 and three Raydium CPMM pools) SHED's figure was 0.994 to 1.052 times CoinGecko's; that test could not reach CoinGecko, so it priced SOL from the SOL and USDC balances of Raydium's SOL/USDC pool, which the data job never does. On a Meteora DBC curve: the curve's quote reserve in US dollars, counted once. A curve that has closed is not a reading. The token's figure is the largest of its pools, and a figure under $5,000 is given only when every known pool was read, because a pool SHED could not read might hold the liquidity.
- **When a read fails.** Pump.fun's and Raydium LaunchLab's curves, Raydium CLMM and any other program are not decoded, and a pool on one of them is a failed read; so is a missing price, an RPC error or a timeout (one retry). Then a token SHED last read under $5,000 stays dropped off while CoinGecko still reports under $10, and a token SHED has never read under the bar is still shown as "trading, liquidity unknown" and judged by the trading bar alone. The snapshot says which on each token (`lq`: `pool`, `chain` or `unknown`; `lqw`: why a read failed) and counts the run's reads in `run.onchain`; "How we count" prints those counts.
- **Whose figure.** A liquidity figure read this way is SHED's own, not CoinGecko's. The page marks it "read on Solana by SHED" on the card and in the wallet list.

The limits. Liquidity is read as of each refresh, so a pool funded for a few minutes between refreshes is not seen. The 4 Dec 04:59 UTC snapshot still carried CoinGecko liquidity figures of $15,813 to $137,327 for six PumpSwap pools of Meteora launches that held $0.00 on Solana at 06:33 UTC (a figure for a token that already dropped off can be one an earlier refresh fetched), and on a bonding curve its figure counts the unsold tokens at the curve's price; SHED does not yet check figures of $10 or more. And no drop-off is dated from the chain: `data/registry.json` only records, for each launch, the first refresh that read it under the bar. The thresholds live in `RULES` in `scripts/fetch-snapshot.mjs` and `api/wallet.js` and are shown on the page. The wallet lookup applies the same rule through the same module, but keeps no memory between lookups, so there a failed read is always "liquidity unknown".

**Warning signs.** Passing the bars doesn't make a token healthy: a token can trade far more than its pool holds, be traded thousands of times a day by a handful of wallets, or show a handful of holders beside thousands of trades. So for every token trading now (still trading or liquidity unknown), the data job reads CoinGecko's `/onchain/networks/solana/tokens/{address}/info`, takes the 24-hour trades, buyers and sellers of each pool CoinGecko lists for the token (the list already read for its history), and notes four plain facts, each with a threshold (`WARN` in `scripts/fetch-snapshot.mjs`):

- its 24-hour volume is over 50 times the liquidity in its main pool (only where the liquidity is known: CoinGecko's figure, or SHED's own reading on Solana where CoinGecko reports under $10);
- its busiest pool (the pool with the most 24-hour volume of those CoinGecko lists for the token) saw at least 1,000 trades in 24 hours, and more than 100 trades for every buyer or seller CoinGecko counts in that pool (buyers plus sellers, so a wallet that does both is counted twice and the real figure per wallet is higher; CoinGecko counts them per pool, so the sign reads one pool and never adds pools up);
- CoinGecko counts fewer than 50 holders (its count is Beta and includes the launchpad's curve or pool account; a count of 1, which may only mean CoinGecko hasn't counted a buyer yet, or a count more than 24 hours old, is not used; nor is a count that CoinGecko's own pool figures contradict, see below);
- CoinGecko reports a mint or freeze authority still set.

A token shows warning signs when it meets at least one; they are never added up into a score. They change nothing else: a token with warning signs still counts as still trading, and no survival figure moves. A sign that can't be measured for a token (22 of the 27 tokens trading in the 3 Dec 18:33 UTC run had liquidity unknown, before SHED read liquidity on Solana, so the first sign couldn't apply to them) counts neither for nor against it, and a token whose info call failed is shown as not checked. The holder count is also left unmeasured where CoinGecko's own figures contradict it: when the buyers CoinGecko counts over 24 hours in the token's busiest pool (the pool with the most 24-hour volume of those CoinGecko lists for it) outnumber that pool's sellers by more than twice the holder count, at least that many wallets bought there without selling there, so either they moved their tokens on, sold them in another pool, or the count missed them, and this data can't say which. On the facts of the 3 Dec 18:49 UTC run that leaves 2 of the 7 tokens with 2 to 49 holders unmeasured (2,222 buyers and 215 sellers beside 22 holders; 1,039 and 79 beside 28); for the other 5 the buyers outnumber the sellers by less than the holder count. The thresholds come from the tokens SHED has followed (the evidence is in `docs/PLAN.md`, design edits 4 and 6), and the snapshot's `warning_signs` block carries each sign's threshold, its wording and the counts. The signs are SHED's reading of CoinGecko data, not CoinGecko's verdict, and none of them proves anything on its own: heavy turnover on a small pool also happens in a launch's first hours, programs that make markets or trade the price gap between pools place thousands of trades from a few wallets on tokens with many holders too, a new token has few holders and the trades beside its holder count are everyone's who traded that day, and an authority that is set has not necessarily been used. CoinGecko's `is_honeypot` field is not used: its check is not supported for Solana. Nor is its GT Score, which was a fifth sign (under 30 of 100) until 3 Dec: CoinGecko doesn't publish how the score is put together and every new launch scores 0 for its age, so the snapshot only records it.

On the page a token with warning signs wears a dark edge round its scale; its card's picture carries each fact in plain words ("… trades in 24 hours from … buyers and … sellers") on a short "Warning signs" line (a holder count that couldn't be measured is named on a "Not measured" line instead, with the two figures that contradict each other); and the closing sentence, the legend, "How we count" and "Share this gecko" carry the counts, all counted one way: over every token trading now, still trading and liquidity unknown together ("… trading now, … with warning signs"), from the snapshot's `ws` and `warning_signs`. The page never judges a sign itself and never calls a token anything but what the facts say.

"Still trading", "dropped off", "liquidity unknown", "trading now" (those two together), warning signs, loosening, copycat notes and the wallet comparison are SHED's labels, worked out from CoinGecko data. They are not CoinGecko fields, and the page says so next to the scene, on the cards and in each section. A liquidity figure marked "read on Solana by SHED" is SHED's own reading of a pool's accounts, not a CoinGecko figure.

### Following launches from birth

CoinGecko's launch listings drop dead pools once launches are about a week old, and a launch that died can't be found in them afterwards (our dead-pool test, `data/deadpool-test.json`). A look-back sample therefore flatters older launches. In the 2 Dec 14:36 UTC snapshot, which still sampled 60 days back, the share of look-back launches still trading a day after launch was 0.2% (1 of 477) for launches 1 to 6 days old, 0 of 94 at 6 to 7 days, then 10% (44 of 434) at 7 to 14 days and 25% (419 of 1,682) at 14 to 60 days. So SHED shows only launches it can judge fairly, and nothing else:

- **Followed from birth.** Every run samples each UTC hour of launches since the previous run, up to 2 launches an hour on each launchpad, adds them to `data/registry.json` and re-checks every launch there on every run. SHED has followed launches this way since 1 Dec.
- **At a random time in the hour.** Until 3 Dec, SHED took the newest launches of each hour. SHED judges trading on 4-hour candles, and a launch made just before a candle closes has its first hours counted toward its first day, so day one looked better than it was. From the 3 Dec 12:17 UTC run on, each launch is picked at a seeded random time in its hour (`rt: 1` in the snapshot), and only these launches count toward day-one figures; the earlier picks are still followed and count toward every other figure. The bias check is in `docs/PLAN.md`.
- **Within 4 hours of the 24-hour line.** A launch lasted a day if it was still trading 24 hours after launch, and drop-off times are good to about 4 hours, because they are read from 4-hour candles. So a launch that dropped off between 24 and 28 hours after launch lasted a day within that margin. In the 3 Dec 22:46 UTC snapshot that was 8 of the 17 random-time launches that lasted a day (17 of 818 judged), 6 of them on Meteora DBC. The rule stays at 24 hours; the page counts the margin from the latest snapshot and states it under "How we count" (`dayMargin` in `index.html`).
- **Backfill.** When this method started, SHED also sampled the launches from the days before, up to six days old, while every pool was still listed, and follows them the same way. The bias check for this, on the same 2 Dec snapshot: launches sampled looking back but under 6 days old lasted a day 0.2% of the time (1 of 477), launches followed from birth 2% (1 of 50, a small sample). Both are low, with none of the jump that starts at 7 days. On 3 Dec the backfill hours still under six days old (from 27 Nov 13:00 UTC) were sampled again at random times; Bonk.fun and StonkFun, added to SHED after the hours from 1 Dec 10:00 to 24:00 UTC had been sampled, were backfilled for those hours the same way.

The snapshot marks each launch (`f: 1` followed from birth, `f: 2` backfilled, `rt: 1` sampled at a random time) and gives the span (`backfill_from`, `backfill_to`). Week-one survival needs launches at least a week old. The snapshot's `week_from` says when the first are (3 Dec 16:00 UTC), but the page waits until every launchpad has 100 (`WEEK_MIN` in `index.html`): with none lasting a week, 100 launches give a 95% range of up to 3.7%, about as narrow as the day-one ranges, where 50 would give up to 7.2%. All rows switch together so they stay comparable, and until then the page shows one-day figures and says when week one starts. Week-one figures count every launch, also those picked at the end of their hour before 3 Dec: the 4-hour candle edge only moves which 24 hours count as the first day, and past 1.5 days those picks did no better than the random-time ones (bias check in `docs/PLAN.md`). One-month survival needs launches followed from birth for 30 days, so the page starts it 30 days after `followed_since` (1 Dec 21:49 UTC), with the first refresh after that on 31 Dec or later, and says so until then. It counts only launches followed from birth (`f: 1`); backfilled launches stay out of it.

### Attribution

Onchain data is credited as "On-chain data powered by" with the official GeckoTerminal lockup (`assets/GT-Lockup-1.svg`, unmodified, from CoinGecko's Brand Kit), linked to the CoinGecko API page, following CoinGecko's attribution guide: directly under the gecko, next to the wallet facts and "A month later", and on every token card and wallet card. The footer also credits "Data powered by CoinGecko API". "How we count" names the endpoints behind each figure. SHED is an independent hackathon entry; it is not made, endorsed or sponsored by CoinGecko.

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
- **An onchain launch list for 30-day survival.** CoinGecko's launch listings drop dead pools after about a week, so a month-old launch that died can't be found in them. SHED's "A month later" figures therefore start from Solana itself: `scripts/sample-30day.mjs` lists the launches on the five launchpads between 25 and 31 Oct from their creation transactions on Solana mainnet, through Helius RPC (`SOLANA_RPC_URL`, a repository secret).
  - Pump.fun: `getSignaturesForAddress` on the Pump.fun mint authority lists every creation that week; a seeded random 1,000 are read with `getTransaction` to get each mint.
  - Meteora DBC and Raydium LaunchLab: Helius's `getTransactionsForAddress` reads every transaction of the program in 10-minute windows, taken in a seeded random order, keeps every creation in them, then draws up to 1,000 per launchpad at random. Bonk.fun and StonkFun run on LaunchLab and are told apart by the platform config account in each creation. LaunchLab's whole week was read; Meteora DBC needed 56 of its 1,008 windows.
  - The draw never looks at how a launch did. Each launch is then judged with CoinGecko by its mint address.
  - Alongside the October sample, the same code lists 1 Dec 09:00 to 16:00 UTC, hours SHED followed from birth, and checks that every followed launch is in the onchain list under the same launchpad: all 37 were. Launchpads without followed launches in those hours (Bonk.fun, StonkFun) are shown with a note.
  - The run made about 6,800 RPC calls, about 205,000 Helius credits by the script's own estimate. The full sample, with every sampled mint and its creation signature, is in `data/sample-30day.json`; the page reads a copy of its figures in `data/sample-30day-summary.json` (`scripts/summarize-sample.mjs`). The script never prints the RPC URL, which holds a key.
- **Pool reserves, read from Solana accounts.** Where CoinGecko reports under $10 of liquidity for a token that meets the trading bar, the data job and the wallet lookup read the token's pools on Solana themselves (`lib/onchain-liquidity.js`, RPC `getMultipleAccounts`): the pool account of Meteora DBC, Meteora DAMM v2, PumpSwap or Raydium CPMM, its two vault token accounts and the quote token's mint, each checked against the layout before a number is taken. That reading is the liquidity rule B uses for the token ("Liquidity read on Solana", above). On 4 Dec the 24 tokens it was built for took 2 RPC calls to read (55 pool accounts, then 31 pools' vaults and the SOL mint). The module never logs or returns the RPC URL, and an error names only the RPC method and a short reason.
- **Wallet connect.** "Connect wallet" uses the Solana wallet the browser injects (Phantom, Solflare, Backpack, or any wallet that provides `window.solana`) and asks only for its public address. Visitors can also paste any address. SHED never asks a wallet to sign a message or a transaction: the lookup is read-only.
- **Token accounts.** The server reads the wallet's token accounts from Solana RPC (`getTokenAccountsByOwner`, for both the Token and Token-2022 programs): every token it holds, the empty accounts of tokens it sold down to zero, and the lamports in each account. It is the fallback when CoinGecko's wallet endpoints fail, and the source of the SOL locked as rent deposits in the accounts of tokens that stopped trading, which closing those accounts would return. SHED only reports it; it doesn't close anything. The read stops at about 40,000 accounts. The live site uses Helius through `SOLANA_RPC_URL`; without it, the public mainnet RPC.

## Project layout

```
index.html                       the page: gecko, timeline, token cards, wallet view, launchpad survival, "A month later", "How we count"
api/wallet.js                    serverless wallet lookup (Solana RPC + CoinGecko)
lib/onchain-liquidity.js         pool reserves read from Solana accounts, shared by the data script and the wallet lookup
api/logo.js                      same-origin copy of a token's logo (CoinGecko and GeckoTerminal image hosts only), so the card can be saved as a picture
api/info.js                      read-only lookup of CoinGecko's info on one token; not called by the page
vercel.json                      gives the wallet function up to 30 seconds
assets/GT-Lockup-1.svg           official GeckoTerminal lockup (Brand Kit), used for attribution; never modified
assets/og-image.png              the link preview: the plain gecko and the wordmark, no figures
scripts/fetch-snapshot.mjs       builds data/snapshot.json and data/registry.json from the CoinGecko API (and pool reserves from Solana RPC)
scripts/sample-30day.mjs         the 30-day sample: launches listed from Solana mainnet (Helius RPC), judged with the CoinGecko API
scripts/summarize-sample.mjs     copies the sample's figures into data/sample-30day-summary.json for the page
scripts/probe-wallet.mjs         one-off probe of CoinGecko's wallet endpoints against the RPC read (prints counts only)
scripts/og-image.mjs             draws assets/og-image.png from the page's own gecko (needs Playwright)
scripts/screenshots.mjs          takes the README's screenshots from the page and the current snapshot (needs Playwright)
data/snapshot.json               latest data (written by the script or the scheduled Action)
data/registry.json               every launch SHED follows (from birth or backfilled), added to on every run
data/sample-30day.json           the 30-day sample: every sampled launch, the calibration and the results
data/sample-30day-summary.json   the sample's figures the page shows
data/coverage.json               one day of new pools on every launchpad-like DEX id
data/deadpool-test.json          the dead-pool test: what CoinGecko still lists of dead launches
docs/                            the plan, the scene's spec, research and concept art
.github/workflows/               refresh-data.yml (data refresh), sample-30day.yml (the 30-day sample), probe-wallet.yml (the wallet probe)
.env.example                     where your API key goes (copy to .env)
package.json                     npm run data, npm run data:test
```

## Built during the hackathon

All of SHED was built from 1 December 2026 onwards.
